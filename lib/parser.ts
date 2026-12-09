/**
 * Turns one line of a Claude Code .jsonl session log into rows.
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
    }
  | { type: "title"; sessionId: string; title: string }
  | { type: "summary"; sessionId?: string; summary: string; leafUuid?: string }
  | { type: "context"; sessionId: string; cwd?: string; gitBranch?: string; ts: number | null }
  | { type: "skip" };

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

  if (!blocks.length) return { type: "skip" };
  return { ...base, blocks };
}

/** A one-line label for a tool call, e.g. "Bash · npm test". */
export function toolLabel(name: string, inputJson: string): string {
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
