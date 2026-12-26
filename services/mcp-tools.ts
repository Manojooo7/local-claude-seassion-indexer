import "server-only";
// The tools Sessiondex offers Claude (or any MCP client) over a local MCP connection:
// search the history, list sessions and projects, read one session, and find the sessions
// that touched a file. All read-only.
//
// What these return goes into another conversation, and from there possibly to a model
// provider, so secrets are always masked here, whatever the display setting says.
import { redact } from "../lib/redact";
import { MARK_END, MARK_START } from "../lib/markers";
import { blockTexts, exportRows, getSession, handoffRows, listProjects, search, filteredSessions, stats, type ListedSession, type ProjectRow, type SessionFilter } from "./queries";
import { fileSessions, touchedFiles } from "./files";
import { getMarks } from "./marks";
import { buildExport, utc } from "../lib/export";
import { buildHandoff } from "../lib/handoff";
import { agentLabel, AGENT_IDS } from "../lib/agents";
import { projectFolder } from "../lib/resume";
import { db } from "./db";
import type { Tool, ToolResult } from "../lib/mcp-protocol";

const DAY = 86_400_000;

/** Where the app runs, for links back to a session. */
export const appUrl = () => (process.env.SESSIONDEX_URL ?? "http://127.0.0.1:3210").replace(/\/+$/, "");

const fail = (text: string): ToolResult => ({ text, isError: true });
const ok = (text: string): ToolResult => ({ text: redact(text) });

/** Collapses whitespace so a snippet stays on one line. */
const flat = (t: string) => t.replace(/\s+/g, " ").trim();

/**
 * A short excerpt of a block around the first search word, cut from the masked text, so a
 * secret is masked whole before it is cut (an FTS snippet could start halfway into one).
 */
export function excerpt(text: string, query: string, max = 360): string {
  const masked = flat(redact(text.replaceAll(MARK_START, "").replaceAll(MARK_END, "")));
  if (masked.length <= max) return masked;
  const lower = masked.toLowerCase();
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/^"+|["*]+$/g, ""))
    .filter(Boolean);
  const hits = words.map((w) => lower.indexOf(w)).filter((i) => i >= 0);
  const at = hits.length ? Math.min(...hits) : 0;
  const start = Math.max(0, Math.min(at - Math.floor(max / 3), masked.length - max));
  // Start and end on a space where there is one nearby, not halfway through a word.
  let from = start;
  if (start > 0) {
    const sp = masked.indexOf(" ", start);
    from = sp >= 0 && sp - start < 30 ? sp + 1 : start;
  }
  let to = Math.min(masked.length, from + max);
  if (to < masked.length) {
    const sp = masked.lastIndexOf(" ", to);
    if (sp > from + max / 2) to = sp;
  }
  return `${from > 0 ? "… " : ""}${masked.slice(from, to)}${to < masked.length ? " …" : ""}`;
}

/** The project a name or folder path picks out, or what went wrong. */
export function resolveProject(text: string, projects: ProjectRow[] = listProjects()): { id: string } | { error: string } {
  const t = text.trim().replace(/[\\/]+$/, "").toLowerCase();
  const norm = (p: ProjectRow) => projectFolder(p.cwd).replace(/[\\/]+$/, "").toLowerCase();
  const exact = projects.filter((p) => norm(p) === t || p.name.toLowerCase() === t || p.id === text.trim());
  const found = exact.length ? exact : projects.filter((p) => norm(p).includes(t));
  if (found.length === 1) return { id: found[0].id };
  if (!found.length) return { error: `No project matches "${text}". Call list_projects to see them.` };
  return {
    error:
      `"${text}" matches ${found.length} projects. Pass one of these folders:\n` +
      found
        .slice(0, 15)
        .map((p) => `- ${projectFolder(p.cwd)}`)
        .join("\n"),
  };
}

/** A whole session ID, from the ID itself or an unambiguous start of it (8 characters or more). */
export function resolveSession(text: string): { id: string } | { error: string } {
  const t = text.trim();
  if (getSession(t)) return { id: t };
  if (t.length < 8) return { error: `No session has the ID "${t}". Give the full ID, or at least its first 8 characters.` };
  const rows = db()
    .prepare("SELECT id FROM sessions WHERE id LIKE ? ESCAPE '\\' LIMIT 2")
    .all(t.replace(/[\\%_]/g, (c) => "\\" + c) + "%") as { id: string }[];
  if (rows.length === 1) return { id: rows[0].id };
  return { error: rows.length ? `More than one session starts with "${t}". Give more of the ID.` : `No session has the ID "${t}".` };
}

/** Shared filters: project, tool, file, since_days, starred, tag, agent. */
function filterFrom(args: Record<string, unknown>): SessionFilter | { error: string } {
  const f: SessionFilter = {};
  if (typeof args.project === "string" && args.project.trim()) {
    const p = resolveProject(args.project);
    if ("error" in p) return p;
    f.projectId = p.id;
  }
  if (typeof args.tool === "string" && args.tool.trim()) f.tool = args.tool.trim();
  if (typeof args.file === "string" && args.file.trim()) f.file = args.file.trim();
  if (typeof args.since_days === "number") f.since = Date.now() - args.since_days * DAY;
  if (args.starred === true) f.starred = true;
  if (typeof args.tag === "string" && args.tag.trim()) f.tag = args.tag.trim().toLowerCase();
  if (typeof args.agent === "string") f.agent = args.agent;
  return f;
}

function sessionLine(s: ListedSession, n: number): string {
  const extra = [
    s.agent !== "claude" ? agentLabel(s.agent) : "",
    s.git_branch && s.git_branch !== "HEAD" ? `branch ${s.git_branch}` : "",
    s.starred ? "starred" : "",
    s.tags.length ? `tags: ${s.tags.join(", ")}` : "",
  ].filter(Boolean);
  return (
    `${n}. ${flat(s.title ?? "") || "Untitled"}\n` +
    `   id: ${s.id} · project: ${projectFolder(s.project_cwd)} · ${utc(s.started_at)} to ${utc(s.ended_at)} · ${s.prompt_count} prompt${s.prompt_count === 1 ? "" : "s"}` +
    (extra.length ? ` · ${extra.join(" · ")}` : "")
  );
}

const FILTER_PROPS = {
  project: { type: "string", description: "Only this project: its folder path, or part of it, or its name." },
  tool: { type: "string", description: 'Only sessions that called this tool, such as "Bash", "Edit" or "WebFetch".' },
  file: { type: "string", description: "Only sessions that changed a file whose path contains this text." },
  since_days: { type: "number", minimum: 0, description: "Only the last N days." },
  starred: { type: "boolean", description: "Only sessions the user starred." },
  tag: { type: "string", description: "Only sessions with this tag." },
  agent: { type: "string", enum: AGENT_IDS, description: "Only sessions written by this coding tool." },
} as const;

const searchHistory: Tool = {
  name: "search_history",
  title: "Search session history",
  description:
    "Full-text search over the user's past Claude Code (and Codex) sessions on this computer: their prompts and the assistant's replies, " +
    "and optionally tool calls and results. Use it to find how something was done before, an earlier decision, an error seen before, or a command that worked. " +
    "Each word must appear; end a word with * to match its prefix. Returns matching excerpts with their session IDs; read one with read_session.",
  inputSchema: {
    type: "object",
    properties: {
      query: { type: "string", description: "Words to search for." },
      include_tool_calls: { type: "boolean", description: "Also search tool calls, their output and thinking. Default false." },
      ...FILTER_PROPS,
      limit: { type: "integer", minimum: 1, maximum: 50, description: "Most excerpts to return. Default 15." },
    },
    required: ["query"],
    additionalProperties: false,
  },
  run(args) {
    const query = String(args.query).trim();
    if (!query) return fail("Give some words to search for.");
    const f = filterFrom(args);
    if ("error" in f) return fail(f.error);
    const hits = search(query, { ...f, includeTools: args.include_tool_calls === true, limit: (args.limit as number) ?? 15 });
    if (!hits.length) return ok(`No matches for "${query}".${args.include_tool_calls ? "" : " Try include_tool_calls: true to search tool output too."}`);
    const texts = blockTexts(hits.map((h) => h.block));
    const out = [`${hits.length} match${hits.length === 1 ? "" : "es"} for "${query}", best first:`, ""];
    hits.forEach((h, i) => {
      out.push(
        `${i + 1}. ${flat(h.title ?? "") || "Untitled"} (${h.kind === "prompt" ? "user prompt" : h.kind})`,
        `   session: ${h.id} · project: ${projectFolder(h.project_cwd)} · ${utc(h.ts)}`,
        `   ${excerpt(texts.get(h.block) ?? h.snippet, query)}`,
        ""
      );
    });
    return ok(out.join("\n").trimEnd());
  },
};

const listSessions: Tool = {
  name: "list_sessions",
  title: "List sessions",
  description:
    "Lists the user's past coding sessions, most recent first, optionally narrowed to a project, a tool used, a file changed, recent days, stars or a tag. " +
    "Use it to see what was worked on lately or in a project. Returns titles and session IDs; read one with read_session.",
  inputSchema: {
    type: "object",
    properties: { ...FILTER_PROPS, limit: { type: "integer", minimum: 1, maximum: 100, description: "Most sessions to return. Default 20." } },
    additionalProperties: false,
  },
  run(args) {
    const f = filterFrom(args);
    if ("error" in f) return fail(f.error);
    const limit = (args.limit as number) ?? 20;
    const rows = filteredSessions(f, limit);
    if (!rows.length) return ok(stats().sessions ? "No sessions match." : "The index is empty. Open Sessiondex and add a session folder in Settings.");
    return ok([`${rows.length} session${rows.length === 1 ? "" : "s"}, most recent first:`, "", ...rows.map((s, i) => sessionLine(s, i + 1))].join("\n"));
  },
};

const listProjectsTool: Tool = {
  name: "list_projects",
  title: "List projects",
  description: "Lists the project folders in the user's session history, most recently active first, with how many sessions each has.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  run() {
    const rows = listProjects();
    if (!rows.length) return ok("The index is empty. Open Sessiondex and add a session folder in Settings.");
    const s = stats();
    return ok(
      [
        `${rows.length} projects, ${s.sessions} sessions. Index last updated ${utc(s.lastIngest?.at ?? null)}.`,
        "",
        ...rows.map((p) => `- ${projectFolder(p.cwd)} · ${p.sessions} session${p.sessions === 1 ? "" : "s"} · last active ${utc(p.last_activity)}`),
      ].join("\n")
    );
  },
};

const MAX_CHARS = 30_000;

/**
 * The handoff note without its opening, which speaks to a new session ("wait for my next
 * instruction"): here the reader is a session looking something up.
 */
export function summary(...args: Parameters<typeof buildHandoff>): string {
  const note = buildHandoff(...args);
  const at = note.indexOf("## Session");
  return `# Summary of an earlier session\n\n${at >= 0 ? note.slice(at) : note}`.trimEnd();
}

const readSession: Tool = {
  name: "read_session",
  title: "Read a session",
  description:
    'Reads one past session by its ID. mode "summary" (the default) gives a short note: what was asked, the files changed and the last reply. ' +
    'mode "full" gives the whole conversation as Markdown, in parts: pass the offset it gives to read the next part.',
  inputSchema: {
    type: "object",
    properties: {
      session_id: { type: "string", description: "The session ID, or its first 8 characters or more." },
      mode: { type: "string", enum: ["summary", "full"], description: 'Default "summary".' },
      include_tool_calls: { type: "boolean", description: 'In "full" mode, also show tool calls and their results. Default false.' },
      offset: { type: "integer", minimum: 0, description: 'In "full" mode, the character to start from. Default 0.' },
      max_chars: { type: "integer", minimum: 1000, maximum: 100_000, description: `In "full" mode, the most characters to return. Default ${MAX_CHARS}.` },
    },
    required: ["session_id"],
    additionalProperties: false,
  },
  run(args) {
    const r = resolveSession(String(args.session_id));
    if ("error" in r) return fail(r.error);
    const s = getSession(r.id)!;
    const link = `Open in Sessiondex: ${appUrl()}/s/${encodeURIComponent(s.id)}`;
    if (args.mode !== "full") return ok(`${summary(s, handoffRows(s.id))}\n\n${link}`);

    const marks = getMarks(s.id);
    const md = redact(
      buildExport({ ...s, tags: marks.tags, note: marks.note }, exportRows(s.id), {
        showThinking: false,
        showMeta: false,
        tools: args.include_tool_calls === true,
      })
    );
    const offset = (args.offset as number) ?? 0;
    const max = (args.max_chars as number) ?? MAX_CHARS;
    if (offset >= md.length) return fail(`offset ${offset} is past the end; the session is ${md.length} characters.`);
    // End a part at a line break where there is one, so a line isn't cut in two.
    let end = Math.min(md.length, offset + max);
    if (end < md.length) {
      const nl = md.lastIndexOf("\n", end);
      if (nl > offset + max / 2) end = nl + 1;
    }
    const part = md.slice(offset, end);
    const tail =
      end < md.length
        ? `\n\n[Characters ${offset}–${end} of ${md.length}. Call read_session again with offset: ${end} for the rest.]`
        : offset > 0
          ? `\n\n[End of session. ${link}]`
          : `\n\n${link}`;
    return ok(part + tail);
  },
};

const fileHistory: Tool = {
  name: "file_history",
  title: "Sessions that touched a file",
  description:
    "Finds the past sessions that read or changed a file. Give a full path for that file's sessions, or part of a path to see which files match.",
  inputSchema: {
    type: "object",
    properties: {
      path: { type: "string", description: "A file path, or part of one, such as src/checkout.ts." },
      project: FILTER_PROPS.project,
    },
    required: ["path"],
    additionalProperties: false,
  },
  run(args) {
    const text = String(args.path).trim();
    if (!text) return fail("Give a file path, or part of one.");
    let projectId: string | undefined;
    if (typeof args.project === "string" && args.project.trim()) {
      const p = resolveProject(args.project);
      if ("error" in p) return fail(p.error);
      projectId = p.id;
    }
    const { files, total } = touchedFiles({ text, projectId, limit: 30 });
    if (!files.length) return ok(`No session read or changed a file whose path contains "${text}".`);
    const exact = files.find((f) => f.path === text || f.path.endsWith("/" + text) || f.path.endsWith("\\" + text));
    const pick = files.length === 1 ? files[0] : exact && files.filter((f) => f.path === exact.path).length === 1 ? exact : undefined;
    if (!pick) {
      return ok(
        [
          `${total} files match "${text}". Call again with one full path:`,
          "",
          ...files.map((f) => `- ${f.path} · ${f.sessions} session${f.sessions === 1 ? "" : "s"}, ${f.changed} changed it · last ${utc(f.last_at)}`),
          ...(total > files.length ? [`… and ${total - files.length} more.`] : []),
        ].join("\n")
      );
    }
    const sessions = fileSessions(pick.path).filter((s) => !projectId || s.project_id === projectId);
    return ok(
      [
        `${pick.path}: ${sessions.length} session${sessions.length === 1 ? "" : "s"}, most recent first:`,
        "",
        ...sessions.map((s, i) => `${sessionLine(s, i + 1)}\n   ${s.edits ? `changed it ${s.edits}×` : "read it only"}${s.reads && s.edits ? `, read it ${s.reads}×` : ""}`),
      ].join("\n")
    );
  },
};

export const TOOLS: Tool[] = [searchHistory, listSessions, readSession, listProjectsTool, fileHistory];

export const INSTRUCTIONS =
  "Sessiondex holds the user's past Claude Code and Codex sessions on this computer. " +
  "When the user refers to earlier work, or when an earlier session would help (how a bug was fixed, why a choice was made, a command that worked), " +
  "search it with search_history or list_sessions, then read the relevant session with read_session. " +
  "Results are as fresh as Sessiondex's last scan. Secrets are masked. Earlier sessions may describe files as they were then, so check the current files before relying on them.";
