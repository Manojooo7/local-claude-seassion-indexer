import { redact } from "./redact";
import { toolLabel } from "./parser";
import { projectFolder } from "./resume";
import { buildTurns, type OutlineRow, type TurnOptions } from "./turns";
import { AGENTS, agentOf } from "./agents";

/**
 * Exports a whole session as one Markdown file: the conversation as the session page shows
 * it, with tool calls and their results folded into <details> blocks.
 *
 * The file is made to leave the app, so secrets are always masked here, whatever the display
 * setting says.
 */
export type ExportSession = {
  id: string;
  title: string | null;
  project_cwd: string;
  git_branch: string | null;
  started_at: number | null;
  ended_at: number | null;
  /** The user's tags and note on the session, if any. */
  tags?: string[];
  note?: string;
  /** The tool that wrote the session; Claude Code if left out. */
  agent?: string;
};
export type ExportRow = OutlineRow & { text: string };
export type ExportOptions = TurnOptions & { tools: boolean };

/** A minute-precision UTC time, the same wherever the file is opened. */
export function utc(ts: number | null): string {
  return ts ? new Date(ts).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "unknown time";
}

/** A code fence longer than any run of backticks in the text, so the text can't close it early. */
export function fence(text: string, lang = ""): string {
  const longest = Math.max(2, ...[...text.matchAll(/`+/g)].map((m) => m[0].length));
  const f = "`".repeat(longest + 1);
  return `${f}${lang}\n${text.replace(/\n+$/, "")}\n${f}`;
}

/** Text that goes inside HTML (a <summary>), with the characters HTML would read escaped. */
const html = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const quote = (text: string) =>
  text
    .trim()
    .split("\n")
    .map((l) => (l ? `> ${l}` : ">"))
    .join("\n");

function jsonOrText(text: string): { body: string; lang: string } {
  try {
    return { body: JSON.stringify(JSON.parse(text), null, 2), lang: "json" };
  } catch {
    return { body: text, lang: "" };
  }
}

/** Who speaks a turn, as the section heading names them. */
function speaker(role: string, sidechain: boolean, kinds: string[], assistant: string): string {
  if (role === "user") {
    if (kinds.every((k) => k === "meta")) return "System";
    return sidechain ? "Task for a subagent" : "You";
  }
  return sidechain ? "Subagent" : assistant;
}

/** A safe download name such as "add-checkout-11111111.md". */
export function exportFileName(session: { id: string; title: string | null }): string {
  const slug = (session.title ?? "")
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "-")
    .slice(0, 60)
    .replace(/-+$/, "");
  return `${slug || "session"}-${session.id.slice(0, 8)}.md`;
}

export function buildExport(session: ExportSession, rows: ExportRow[], opts: ExportOptions): string {
  const { turns, resultFor } = buildTurns(rows, opts);
  const agent = AGENTS[agentOf(session.agent)];

  const out: string[] = [`# ${session.title?.trim() || "Untitled session"}`, ""];
  out.push(`- Project folder: \`${projectFolder(session.project_cwd)}\``);
  if (session.git_branch && session.git_branch !== "HEAD") out.push(`- Git branch: \`${session.git_branch}\``);
  if (agent !== AGENTS.claude) out.push(`- Written with: ${agent.label}`);
  out.push(
    `- Started: ${utc(session.started_at)}`,
    `- Ended: ${utc(session.ended_at)}`,
    `- Session ID: \`${session.id}\``
  );
  if (session.tags?.length) out.push(`- Tags: ${session.tags.map((t) => `\`${t}\``).join(", ")}`);
  out.push("");
  if (session.note?.trim()) out.push("> **Note**", ">", quote(session.note), "");
  out.push(
    "_Exported from Sessiondex. Things that look like secrets are masked._",
    ""
  );

  let last = "";
  let wrote = false;
  for (const t of turns) {
    const blocks = t.blocks.filter((b) => opts.tools || b.kind !== "tool_use");
    if (!blocks.length) continue;
    const who = speaker(t.role, t.sidechain, blocks.map((b) => b.kind), agent.assistant);
    // One heading per change of speaker: Claude often answers in many small messages.
    if (who !== last) {
      out.push(`## ${who} · ${utc(t.ts)}`, "");
      last = who;
    }
    for (const b of blocks) {
      out.push(...block(b, b.tool_use_id ? resultFor.get(b.tool_use_id) : undefined), "");
      wrote = true;
    }
  }
  if (!wrote) out.push("_This session has no messages to show._", "");

  return redact(out.join("\n").trimEnd() + "\n");
}

function block(b: ExportRow, result: ExportRow | undefined): string[] {
  switch (b.kind) {
    case "prompt":
    case "text":
      return [b.text.trim()];
    case "thinking":
      return ["> **Thinking**", ">", quote(b.text)];
    case "meta":
      return ["<details>", "<summary>System message</summary>", "", fence(b.text), "", "</details>"];
    case "tool_use": {
      const label = toolLabel(b.tool_name ?? "tool", b.text);
      const input = jsonOrText(b.text);
      const lines = ["<details>", `<summary>Tool: ${html(label)}${result?.is_error ? " (error)" : ""}</summary>`, ""];
      lines.push(fence(input.body, input.lang), "");
      if (result) lines.push(result.is_error ? "Error:" : "Result:", "", fence(result.text), "");
      else lines.push("_No result was recorded._", "");
      lines.push("</details>");
      return lines;
    }
    case "tool_result":
      // A result whose call isn't in the log.
      return [b.is_error ? "Tool error:" : "Tool result:", "", fence(b.text)];
    default:
      return [b.text];
  }
}
