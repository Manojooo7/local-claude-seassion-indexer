import { redact } from "./redact";
import { projectFolder } from "./resume";

/**
 * A handoff note: a short Markdown summary of an old session to paste into a new one.
 * It works when the original log is gone, and it starts a clean context instead of
 * reloading every message.
 *
 * The note is made to leave the app, so secrets are always masked here, whatever the
 * display setting says.
 */
export type HandoffSession = {
  id: string;
  title: string | null;
  project_cwd: string;
  git_branch: string | null;
  started_at: number | null;
  ended_at: number | null;
};
export type HandoffInput = { kind: string; text: string; tool_name: string | null };

export const LIMITS = {
  promptChars: 600,
  firstPrompts: 3,
  lastPrompts: 12,
  files: 40,
  replyChars: 2000,
};

const day = (ts: number | null) => (ts ? new Date(ts).toISOString().slice(0, 10) : "unknown");

function clip(text: string, max: number): string {
  const t = text.trim();
  return t.length > max ? t.slice(0, max).trimEnd() + " …" : t;
}

/** Indents a multi-line text so it stays inside its list item. */
const indent = (text: string) => text.replace(/\n/g, "\n   ");

/** The file a tool call changed, read from its JSON input (which may have been clipped). */
export function changedFile(input: string): string | undefined {
  const m = /"(?:file_path|notebook_path)"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(input);
  if (!m) return undefined;
  try {
    return JSON.parse(`"${m[1]}"`) as string;
  } catch {
    return m[1];
  }
}

export function buildHandoff(session: HandoffSession, rows: HandoffInput[]): string {
  const prompts = rows.filter((r) => r.kind === "prompt" && r.text.trim() && r.text !== "[image]");
  const lastReply = [...rows].reverse().find((r) => r.kind === "text" && r.text.trim());
  const files: string[] = [];
  for (const r of rows) {
    const f = r.kind === "tool_use" ? changedFile(r.text) : undefined;
    if (f && !files.includes(f)) files.push(f);
  }

  const cwd = projectFolder(session.project_cwd);
  const out: string[] = [
    `# Handoff from an earlier Claude Code session`,
    "",
    "This note carries over context from an earlier session so we can pick up where it left off. " +
      "Read it, check the current state of the files it mentions, since they may have changed, then wait for my next instruction.",
    "",
    "## Session",
    "",
    `- Title: ${session.title?.trim() || "Untitled"}`,
    `- Project folder: \`${cwd}\``,
  ];
  if (session.git_branch && session.git_branch !== "HEAD") out.push(`- Git branch: \`${session.git_branch}\``);
  out.push(`- When: ${day(session.started_at)} to ${day(session.ended_at)}`, `- Session ID: ${session.id}`, "");

  out.push("## What I asked", "");
  if (!prompts.length) out.push("No prompts were recorded.");
  const { firstPrompts: a, lastPrompts: b } = LIMITS;
  const shown =
    prompts.length > a + b
      ? [...prompts.slice(0, a).map((p, i) => [i, p] as const), null, ...prompts.slice(-b).map((p, i) => [prompts.length - b + i, p] as const)]
      : prompts.map((p, i) => [i, p] as const);
  for (const item of shown) {
    if (!item) {
      out.push(`… ${prompts.length - a - b} more prompts in between …`);
      continue;
    }
    const [i, p] = item;
    out.push(`${i + 1}. ${indent(clip(p.text, LIMITS.promptChars))}`);
  }
  out.push("");

  if (files.length) {
    out.push("## Files changed", "");
    for (const f of files.slice(0, LIMITS.files)) out.push(`- \`${f}\``);
    if (files.length > LIMITS.files) out.push(`- … and ${files.length - LIMITS.files} more`);
    out.push("");
  }

  if (lastReply) {
    out.push("## Where it ended", "", "Claude's last reply:", "");
    out.push(...clip(lastReply.text, LIMITS.replyChars).split("\n").map((l) => (l ? `> ${l}` : ">")));
    out.push("");
  }

  return redact(out.join("\n").trimEnd() + "\n");
}
