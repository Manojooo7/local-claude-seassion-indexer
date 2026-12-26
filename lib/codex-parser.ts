/**
 * Turns one line of a Codex CLI session log (a "rollout" file, ~/.codex/sessions/YYYY/MM/DD/
 * rollout-<time>-<id>.jsonl) into the same rows a Claude Code line becomes.
 *
 * Current logs wrap every item as {timestamp, type, payload}: session_meta, turn_context,
 * response_item (messages, reasoning, tool calls and their output) and event_msg (token
 * counts, plus copies of the messages that are ignored here so nothing shows twice). Logs
 * from before mid-2025 write the bare items with no wrapper. Like the Claude Code format,
 * none of this is a stable public API, so every field is read defensively.
 */
import crypto from "node:crypto";
import type { Block, ParsedLine, Usage } from "./parser";

const MAX_BLOCK = 100_000; // same limit as Claude Code blocks

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);
const tokens = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);

function clip(s: string): string {
  return s.length > MAX_BLOCK ? s.slice(0, MAX_BLOCK) + `\n… [truncated ${s.length - MAX_BLOCK} characters]` : s;
}

function parseTs(v: unknown): number | null {
  const s = str(v);
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : t;
}

/** Codex session IDs are UUIDs, and the log's file name ends with one. */
export function codexSessionId(fileName: string): string | undefined {
  return /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl$/i.exec(fileName)?.[1]?.toLowerCase();
}

export const isCodexLog = (fileName: string) => /^rollout-.*\.jsonl$/.test(fileName) && !!codexSessionId(fileName);

/**
 * Codex items have no ID of their own. A hash of the line is stable across rescans, so a
 * line read twice (a rescan from the start, a file found in two sources) is stored once.
 */
const lineId = (line: string) => crypto.createHash("sha1").update(line).digest("hex").slice(0, 20);

/**
 * Text Codex adds to the user's turn that the person did not type: the environment and
 * AGENTS.md instructions, notes on aborted turns and the like. They are wrapped in a tag
 * such as <environment_context>…</environment_context>.
 */
function looksInjected(text: string): boolean {
  const t = text.trim();
  if (t.startsWith("# AGENTS.md instructions for ")) return true;
  const open = /^<([a-z][\w -]*)>/i.exec(t);
  return !!open && t.endsWith(`</${open[1]}>`);
}

/** The text of a tool's output: a string, {content, success}, or a list of content items. */
function outputText(out: unknown): { text: string; isError: boolean } {
  if (typeof out === "string") {
    // Older logs store the shell result as JSON: {"output": "...", "metadata": {"exit_code": 1}}.
    if (out.startsWith("{")) {
      try {
        const v = JSON.parse(out);
        if (isObj(v) && typeof v.output === "string") {
          const code = isObj(v.metadata) ? v.metadata.exit_code : undefined;
          return { text: v.output, isError: typeof code === "number" && code !== 0 };
        }
      } catch {
        /* plain text that starts with a brace */
      }
    }
    return { text: out, isError: false };
  }
  if (Array.isArray(out)) return { text: contentText(out), isError: false };
  if (isObj(out)) {
    const inner = outputText(out.content ?? out.content_items ?? "");
    return { text: inner.text, isError: out.success === false || inner.isError };
  }
  return { text: "", isError: false };
}

function contentText(items: unknown[]): string {
  return items
    .map((c) => {
      if (!isObj(c)) return "";
      if (typeof c.text === "string") return c.text;
      if (c.type === "input_image" || c.type === "image") return "[image]";
      return "";
    })
    .filter(Boolean)
    .join("\n");
}

/** The patch text when a call is Codex's file-editing tool, in any of the shapes it has had. */
function patchOf(name: string, args: unknown): string | undefined {
  if (name === "apply_patch") {
    if (typeof args === "string") return args;
    if (isObj(args)) return str(args.input) ?? str(args.patch);
  }
  // Older models call it through the shell: ["apply_patch", "*** Begin Patch …"].
  if ((name === "shell" || name === "local_shell") && isObj(args) && Array.isArray(args.command)) {
    const cmd = args.command;
    if (cmd[0] === "apply_patch" && typeof cmd[1] === "string") return cmd[1];
  }
  return undefined;
}

function toolCall(index: number, name: string, callId: string | undefined, args: unknown): Block {
  const patch = patchOf(name, args);
  if (patch !== undefined) return { index, kind: "tool_use", toolName: "apply_patch", toolUseId: callId, text: clip(patch) };
  const text = typeof args === "string" ? args : JSON.stringify(args ?? {}, null, 2);
  return { index, kind: "tool_use", toolName: name || "tool", toolUseId: callId, text: clip(text) };
}

/** Arguments are a JSON string; anything that does not parse is kept as text. */
function parseArgs(v: unknown): unknown {
  if (typeof v !== "string") return v;
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
}

/** The rows for one response item: a message, reasoning, a tool call or a tool's output. */
function responseItem(item: Json, base: Omit<Extract<ParsedLine, { type: "message" }>, "blocks" | "role">): ParsedLine {
  const message = (role: "user" | "assistant" | "system", blocks: Block[]): ParsedLine =>
    blocks.length ? { ...base, role, blocks } : { type: "skip" };

  switch (item.type) {
    case "message": {
      const role = str(item.role);
      const parts = Array.isArray(item.content) ? item.content : [];
      const blocks: Block[] = [];
      parts.forEach((c, i) => {
        if (!isObj(c)) return;
        const text = c.type === "input_image" ? "[image]" : str(c.text);
        if (!text?.trim()) return;
        let kind: Block["kind"] = role === "user" ? "prompt" : role === "assistant" ? "text" : "meta";
        if (kind === "prompt" && looksInjected(text)) kind = "meta";
        blocks.push({ index: i, kind, text: clip(text) });
      });
      if (role === "user") return message("user", blocks);
      if (role === "assistant") return message("assistant", blocks);
      return message("system", blocks); // developer and system instructions
    }
    case "reasoning": {
      // Codex keeps the reasoning itself encrypted; the summary is what can be shown.
      const parts = [
        ...(Array.isArray(item.summary) ? item.summary : []),
        ...(Array.isArray(item.content) ? item.content : []),
      ];
      const text = contentText(parts).trim();
      return message("assistant", text ? [{ index: 0, kind: "thinking", text: clip(text) }] : []);
    }
    case "function_call":
      return message("assistant", [toolCall(0, str(item.name) ?? "tool", str(item.call_id), parseArgs(item.arguments))]);
    case "custom_tool_call":
      return message("assistant", [toolCall(0, str(item.name) ?? "tool", str(item.call_id), item.input)]);
    case "local_shell_call": {
      const action = isObj(item.action) ? item.action : {};
      const args = { command: action.command, workdir: action.working_directory };
      return message("assistant", [toolCall(0, "shell", str(item.call_id) ?? str(item.id), args)]);
    }
    case "web_search_call": {
      const action = isObj(item.action) ? item.action : {};
      return message("assistant", [toolCall(0, "web_search", str(item.id), action)]);
    }
    case "function_call_output":
    case "custom_tool_call_output": {
      const { text, isError } = outputText(item.output);
      return message("user", [{ index: 0, kind: "tool_result", toolUseId: str(item.call_id), isError, text: clip(text) }]);
    }
    default:
      return { type: "skip" };
  }
}

/** Tokens of the last response, from a token_count event. */
function readUsage(info: Json): Usage | undefined {
  const last = isObj(info.last_token_usage) ? info.last_token_usage : undefined;
  const total = isObj(info.total_token_usage) ? info.total_token_usage : undefined;
  if (!last) return undefined;
  const input = tokens(last.input_tokens);
  const cached = Math.min(tokens(last.cached_input_tokens), input);
  const usage: Usage = {
    // Codex repeats a token_count event without a new response in between. The running
    // total only grows with a new response, so it tells one response from a repeat.
    messageId: `total-${tokens(total?.total_tokens) || lineIdOf(last)}`,
    model: null,
    // OpenAI counts cached input inside input_tokens; the index keeps them apart like Claude's.
    input: input - cached,
    output: tokens(last.output_tokens),
    cacheWrite: tokens(last.cache_write_input_tokens),
    cacheRead: cached,
  };
  return usage.input || usage.output || usage.cacheWrite || usage.cacheRead ? usage : undefined;
}
const lineIdOf = (v: unknown) => lineId(JSON.stringify(v));

/**
 * Parses one line. `sessionId` comes from the file name, because only the first line of a
 * Codex log names its session.
 */
export function parseCodexLine(line: string, sessionId: string): ParsedLine | null {
  let d: unknown;
  try {
    d = JSON.parse(line);
  } catch {
    return null; // caller counts this as a bad line
  }
  if (!isObj(d)) return null;

  const wrapped = isObj(d.payload) && typeof d.type === "string";
  const kind = wrapped ? (d.type as string) : undefined;
  const item = wrapped ? (d.payload as Json) : d;
  const ts = parseTs(d.timestamp);

  if (kind === "session_meta" || (!wrapped && str(d.id) && str(d.timestamp) && d.type === undefined)) {
    const git = isObj(item.git) ? item.git : {};
    const cwd = str(item.cwd);
    const gitBranch = str(git.branch);
    return cwd || gitBranch ? { type: "context", sessionId, cwd, gitBranch, ts: parseTs(item.timestamp) ?? ts } : { type: "skip" };
  }
  if (kind === "turn_context") {
    const cwd = str(item.cwd);
    const model = str(item.model);
    return cwd || model ? { type: "context", sessionId, cwd, model, ts } : { type: "skip" };
  }
  if (kind === "event_msg") {
    if (item.type !== "token_count" || !isObj(item.info)) return { type: "skip" };
    const usage = readUsage(item.info);
    return usage ? { type: "usage", sessionId, ts, isSidechain: false, usage } : { type: "skip" };
  }
  if (wrapped && kind !== "response_item") return { type: "skip" }; // compacted, world_state, …

  return responseItem(item, {
    type: "message",
    uuid: lineId(line),
    parentUuid: null,
    sessionId,
    ts,
    isSidechain: false,
  });
}
