/**
 * Turns one line of a Claude Code .jsonl session log into rows (lib/codex-parser.ts does the
 * same for Codex logs).
 * The format is not a stable public API, so every field is read defensively
 * and anything unrecognised is skipped rather than treated as an error.
 */

export type Block = {
  index: number;
  kind: "prompt" | "text" | "thinking" | "tool_use" | "tool_result" | "meta";
  text: string;
  toolName?: string;
  toolUseId?: string;
  isError?: boolean;
};

/** Tokens one API response used, as Claude Code logs them on its assistant lines. */
export type Usage = {
  /** The response's message id; Claude Code writes one line per content block, each repeating it. */
  messageId: string;
  model: string | null;
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
};

export type ParsedLine =
  | {
      type: "message";
      uuid: string;
      parentUuid: string | null;
      sessionId: string;
      role: "user" | "assistant" | "system";
      ts: number | null;
      cwd?: string;
      gitBranch?: string;
      isSidechain: boolean;
      blocks: Block[];
      usage?: Usage;
    }
  | { type: "usage"; sessionId: string; ts: number | null; isSidechain: boolean; usage: Usage }
  | { type: "title"; sessionId: string; title: string }
  | { type: "summary"; sessionId?: string; summary: string; leafUuid?: string }
  | { type: "context"; sessionId: string; cwd?: string; gitBranch?: string; model?: string; ts: number | null }
  | { type: "skip" };

import { PATCH_TOOL, patchFiles } from "./file-path";

const MAX_BLOCK = 100_000; // characters kept per block; huge tool outputs are cut

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

function clip(s: string): string {
  return s.length > MAX_BLOCK ? s.slice(0, MAX_BLOCK) + `\n… [truncated ${s.length - MAX_BLOCK} characters]` : s;
}

function parseTs(v: unknown): number | null {
  const s = str(v);
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : t;
}

/** Things Claude Code injects into the user turn that the person did not type. */
const tokens = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);

/** The token usage on an assistant line, or undefined when it has none (or only zeros). */
function readUsage(d: Json, msg: Json, uuid: string): Usage | undefined {
  const u = msg.usage;
  if (!isObj(u)) return undefined;
  const usage: Usage = {
    messageId: str(msg.id) ?? str(d.requestId) ?? uuid,
    model: str(msg.model) ?? null,
    input: tokens(u.input_tokens),
    output: tokens(u.output_tokens),
    cacheWrite: tokens(u.cache_creation_input_tokens),
    cacheRead: tokens(u.cache_read_input_tokens),
  };
  return usage.input || usage.output || usage.cacheWrite || usage.cacheRead ? usage : undefined;
}

function looksInjected(text: string): boolean {
  const t = text.trimStart();
  return (
    t.startsWith("<command-name>") ||
    t.startsWith("<command-message>") ||
    t.startsWith("<local-command-stdout>") ||
    t.startsWith("<local-command-stderr>") ||
    t.startsWith("Caveat: The messages below were generated")
  );
}

function toolResultText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((c) => {
        if (!isObj(c)) return "";
        if (c.type === "text") return str(c.text) ?? "";
        if (c.type === "image") return "[image]";
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

export function parseLine(line: string): ParsedLine | null {
  let d: unknown;
  try {
    d = JSON.parse(line);
  } catch {
    return null; // caller counts this as a bad line
  }
  if (!isObj(d)) return null;

  const type = str(d.type);
  const sessionId = str(d.sessionId);

  if (type === "ai-title" && sessionId && str(d.aiTitle)) {
    return { type: "title", sessionId, title: str(d.aiTitle)! };
  }
  if (type === "summary" && str(d.summary)) {
    return { type: "summary", sessionId, summary: str(d.summary)!, leafUuid: str(d.leafUuid) };
  }

  if (type !== "user" && type !== "assistant" && type !== "system") {
    // Not a message, but it may still tell us where the session ran.
    if (sessionId && (str(d.cwd) || str(d.gitBranch))) {
      return { type: "context", sessionId, cwd: str(d.cwd), gitBranch: str(d.gitBranch), ts: parseTs(d.timestamp) };
    }
    return { type: "skip" };
  }

  const uuid = str(d.uuid);
  if (!uuid || !sessionId) return { type: "skip" };

  const base = {
    type: "message" as const,
    uuid,
    parentUuid: str(d.parentUuid) ?? null,
    sessionId,
    role: type as "user" | "assistant" | "system",
    ts: parseTs(d.timestamp),
    cwd: str(d.cwd),
    gitBranch: str(d.gitBranch),
    isSidechain: d.isSidechain === true,
  };

  // System lines: keep only those that carry readable text.
  if (type === "system") {
    const text = str(d.content);
    return text ? { ...base, blocks: [{ index: 0, kind: "meta", text: clip(text) }] } : { type: "skip" };
  }

  const msg = isObj(d.message) ? d.message : undefined;
  if (!msg) return { type: "skip" };
  const isMeta = d.isMeta === true;
  const content = msg.content;
  const blocks: Block[] = [];

  const pushText = (text: string, index: number) => {
    if (!text.trim()) return;
    let kind: Block["kind"] = type === "user" ? "prompt" : "text";
    if (type === "user" && (isMeta || looksInjected(text))) kind = "meta";
    blocks.push({ index, kind, text: clip(text) });
  };

  if (typeof content === "string") {
    pushText(content, 0);
  } else if (Array.isArray(content)) {
    content.forEach((b, i) => {
      if (!isObj(b)) return;
      switch (b.type) {
        case "text":
          pushText(str(b.text) ?? "", i);
          break;
        case "thinking": {
          const t = str(b.thinking);
          if (t?.trim()) blocks.push({ index: i, kind: "thinking", text: clip(t) });
          break;
        }
        case "tool_use":
          blocks.push({
            index: i,
            kind: "tool_use",
            toolName: str(b.name) ?? "tool",
            toolUseId: str(b.id),
            text: clip(JSON.stringify(b.input ?? {}, null, 2)),
          });
          break;
        case "tool_result":
          blocks.push({
            index: i,
            kind: "tool_result",
            toolUseId: str(b.tool_use_id),
            isError: b.is_error === true,
            text: clip(toolResultText(b.content)),
          });
          break;
        case "image":
          blocks.push({ index: i, kind: type === "user" ? "prompt" : "text", text: "[image]" });
          break;
        default:
          break; // unknown block type: ignore
      }
    });
  }

  const usage = type === "assistant" ? readUsage(d, msg, uuid) : undefined;
  if (!blocks.length) {
    // Nothing to show, but the tokens it used still count.
    return usage ? { type: "usage", sessionId, ts: base.ts, isSidechain: base.isSidechain, usage } : { type: "skip" };
  }
  return usage ? { ...base, blocks, usage } : { ...base, blocks };
}

/** Codex's shell tool takes argv, often ["bash", "-lc", "<script>"]: show the script. */
function shellCommand(v: unknown): string | undefined {
  if (!Array.isArray(v) || !v.every((x) => typeof x === "string")) return undefined;
  const i = v.findIndex((x) => x === "-c" || x === "-lc");
  return i >= 0 && i === v.length - 2 ? v[i + 1] : v.join(" ");
}

/** A one-line label for a tool call, e.g. "Bash · npm test". */
export function toolLabel(name: string, inputJson: string): string {
  // Codex's patches are plain text: name the files they touch.
  if (name === PATCH_TOOL) {
    const files = patchFiles(inputJson);
    const shown = files.slice(0, 3).join(", ") + (files.length > 3 ? ` +${files.length - 3} more` : "");
    return files.length ? `${name} · ${shown}` : name;
  }
  let input: Json = {};
  try {
    const v = JSON.parse(inputJson);
    if (isObj(v)) input = v;
  } catch {
    /* truncated input */
  }
  const hint =
    str(input.description) ??
    str(input.command) ??
    shellCommand(input.command) ??
    str(input.cmd) ??
    str(input.file_path) ??
    str(input.path) ??
    str(input.pattern) ??
    str(input.url) ??
    str(input.query) ??
    str(input.prompt) ??
    "";
  const oneLine = hint.replace(/\s+/g, " ").trim();
  return oneLine ? `${name} · ${oneLine.length > 90 ? oneLine.slice(0, 90) + "…" : oneLine}` : name;
}
