import "server-only";
import { db, getMeta } from "./db";
import type { OutlineRow } from "../lib/turns";
import type { ExportRow } from "../lib/export";
import { marksFor } from "./marks";
import { PATCH_TOOL } from "../lib/file-path";

export type ProjectRow = { id: string; cwd: string; name: string; last_activity: number | null; sessions: number };
export type SessionRow = {
  id: string;
  project_id: string;
  project_name: string;
  project_cwd: string;
  title: string | null;
  git_branch: string | null;
  started_at: number | null;
  ended_at: number | null;
  message_count: number;
  prompt_count: number;
  /** The tool that wrote the log: claude | codex. */
  agent: string;
};
/** A session in a list, with the star, tags and note marker the user added. */
export type ListedSession = SessionRow & { starred: boolean; hasNote: boolean; tags: string[] };
const SESSION_COLS = `s.id, s.project_id, p.name AS project_name, p.cwd AS project_cwd, s.title, s.git_branch,
  s.started_at, s.ended_at, s.message_count, s.prompt_count, s.agent`;

export function listProjects(): ProjectRow[] {
  return db()
    .prepare(
      `SELECT p.*, (SELECT COUNT(*) FROM sessions s WHERE s.project_id = p.id) AS sessions
       FROM projects p ORDER BY last_activity DESC NULLS LAST`
    )
    .all() as ProjectRow[];
}

export function getProject(id: string): ProjectRow | undefined {
  return db()
    .prepare(`SELECT p.*, (SELECT COUNT(*) FROM sessions s WHERE s.project_id = p.id) AS sessions FROM projects p WHERE id = ?`)
    .get(id) as ProjectRow | undefined;
}

/** The project a session belongs to, read from the sessions table alone. */
export function sessionProjectId(id: string): string | undefined {
  return (db().prepare("SELECT project_id FROM sessions WHERE id = ?").get(id) as { project_id: string } | undefined)?.project_id;
}

/** True while the project still has a row, which it loses with its last session. */
export function projectExists(id: string): boolean {
  return !!db().prepare("SELECT 1 FROM projects WHERE id = ?").get(id);
}

function withMarks(rows: SessionRow[]): ListedSession[] {
  const marks = marksFor(rows.map((r) => r.id));
  return rows.map((r) => ({ ...r, starred: false, hasNote: false, tags: [], ...marks.get(r.id) }));
}

/**
 * Sessions, most recent first. `starred` keeps only starred ones and `tag` only those with
 * that tag; both can be combined with a project. `where`/`args` add raw conditions on `s`.
 */
export function recentSessions(
  limit = 50,
  projectId?: string,
  filter: { starred?: boolean; tag?: string; where?: string[]; args?: (string | number)[] } = {}
): ListedSession[] {
  const { where, args } = filterSql({ projectId, starred: filter.starred, tag: filter.tag });
  where.push(...(filter.where ?? []));
  args.push(...(filter.args ?? []), limit);
  const rows = db()
    .prepare(
      `SELECT ${SESSION_COLS} FROM sessions s JOIN projects p ON p.id = s.project_id
       ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY s.ended_at DESC NULLS LAST LIMIT ?`
    )
    .all(...args) as SessionRow[];
  return withMarks(rows);
}

/** How many indexed sessions are starred. */
export function starredCount(): number {
  return (
    db()
      .prepare("SELECT COUNT(*) AS n FROM session_marks mk JOIN sessions s ON s.id = mk.session_id WHERE mk.starred = 1")
      .get() as { n: number }
  ).n;
}

export function getSession(id: string): SessionRow | undefined {
  return db()
    .prepare(`SELECT ${SESSION_COLS} FROM sessions s JOIN projects p ON p.id = s.project_id WHERE s.id = ?`)
    .get(id) as SessionRow | undefined;
}

/** Every block of a session in order, without the text (cheap even for huge sessions). */
export function sessionOutline(id: string): OutlineRow[] {
  return db()
    .prepare(
      `SELECT rowid, uuid, role, kind, tool_name, tool_use_id, is_error, is_sidechain, ts
       FROM messages WHERE session_id = ? ORDER BY ts, rowid`
    )
    .all(id) as OutlineRow[];
}

/** Text of the given blocks, keyed by rowid. */
export function blockTexts(rowids: number[]): Map<number, string> {
  if (!rowids.length) return new Map();
  const rows = db()
    .prepare(`SELECT rowid, text FROM messages WHERE rowid IN (SELECT value FROM json_each(?))`)
    .all(JSON.stringify(rowids)) as { rowid: number; text: string }[];
  return new Map(rows.map((r) => [r.rowid, r.text]));
}

export type SearchHit = SessionRow & { uuid: string; block: number; kind: string; snippet: string; ts: number | null };

import { MARK_START, MARK_END } from "../lib/markers";
export { MARK_START, MARK_END };

/** Tools that change files; their input names the file in file_path (notebook_path for notebooks). */
export const FILE_TOOLS = ["Edit", "MultiEdit", "Write", "NotebookEdit"] as const;

/** What a search, or a list of sessions, can be narrowed to. Every filter is optional. */
export type SessionFilter = {
  projectId?: string;
  /** Sessions written by this tool: claude | codex. */
  agent?: string;
  /** Sessions that called this tool at least once, subagents included. */
  tool?: string;
  /** Sessions that changed a file whose path contains this text (case-insensitive). */
  file?: string;
  starred?: boolean;
  tag?: string;
  /** Epoch ms: in a search, matches from this time on; in a list, sessions active since then. */
  since?: number;
};

export function hasFilter(f: SessionFilter): boolean {
  return Boolean(f.projectId || f.agent || f.tool || f.file?.trim() || f.starred || f.tag || f.since);
}

const likeContains = (text: string) => `%${text.replace(/[\\%_]/g, (c) => "\\" + c)}%`;

/** SQL conditions on the session alias `s` (time is left to the caller). */
function filterSql(f: SessionFilter): { where: string[]; args: (string | number)[] } {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (f.projectId) {
    where.push("s.project_id = ?");
    args.push(f.projectId);
  }
  if (f.agent) {
    where.push("s.agent = ?");
    args.push(f.agent);
  }
  if (f.tool) {
    where.push("EXISTS (SELECT 1 FROM messages tm WHERE tm.tool_name = ? AND tm.session_id = s.id)");
    args.push(f.tool);
  }
  const file = f.file?.trim();
  if (file) {
    // A tool input cut at the block size limit is no longer valid JSON: match its raw text then.
    // Codex's apply_patch input is the patch: match the paths in its file headers.
    where.push(
      `(EXISTS (SELECT 1 FROM messages fm
         WHERE fm.tool_name IN (${FILE_TOOLS.map(() => "?").join(",")}) AND fm.session_id = s.id
           AND (CASE WHEN json_valid(fm.text)
                  THEN coalesce(json_extract(fm.text, '$.file_path'), json_extract(fm.text, '$.notebook_path'), '')
                  ELSE fm.text END) LIKE ? ESCAPE '\\')
        OR EXISTS (SELECT 1 FROM messages pm, json_each(patch_files(pm.text)) pf
         WHERE pm.tool_name = '${PATCH_TOOL}' AND pm.kind = 'tool_use' AND pm.session_id = s.id
           AND resolve_in((SELECT cwd FROM projects WHERE id = s.project_id), pf.value) LIKE ? ESCAPE '\\'))`
    );
    args.push(...FILE_TOOLS, likeContains(file), likeContains(file));
  }
  if (f.starred) where.push("EXISTS (SELECT 1 FROM session_marks mk WHERE mk.session_id = s.id AND mk.starred = 1)");
  if (f.tag) {
    where.push("EXISTS (SELECT 1 FROM session_tags t WHERE t.session_id = s.id AND t.tag = ?)");
    args.push(f.tag);
  }
  return { where, args };
}

/** Sessions matching the filters with no search words, most recent first. */
export function filteredSessions(f: SessionFilter, limit = 200): ListedSession[] {
  const { where, args } = filterSql(f);
  if (f.since) {
    where.push("s.ended_at >= ?");
    args.push(f.since);
  }
  return recentSessions(limit, undefined, { where, args });
}

/** How many sessions each coding tool wrote, most first. */
export function agentCounts(): { agent: string; sessions: number }[] {
  return db()
    .prepare("SELECT agent, COUNT(*) AS sessions FROM sessions GROUP BY agent ORDER BY sessions DESC, agent")
    .all() as { agent: string; sessions: number }[];
}

/** Every tool name that appears in a tool call, most used first. */
export function toolNames(): { name: string; calls: number }[] {
  return db()
    .prepare(
      `SELECT tool_name AS name, COUNT(*) AS calls FROM messages WHERE tool_name IS NOT NULL
       GROUP BY tool_name ORDER BY calls DESC, name`
    )
    .all() as { name: string; calls: number }[];
}

/**
 * Full-text search. Each word is quoted, so FTS syntax in user input is treated as plain text;
 * a trailing * on a word keeps prefix matching.
 */
export function search(
  q: string,
  opts: SessionFilter & { includeTools?: boolean; limit?: number } = {}
): SearchHit[] {
  const terms = q
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => {
      const prefix = t.endsWith("*");
      const word = (prefix ? t.slice(0, -1) : t).replace(/"/g, '""');
      return word ? `"${word}"${prefix ? "*" : ""}` : "";
    })
    .filter(Boolean);
  if (!terms.length) return [];

  const kinds = opts.includeTools
    ? `('prompt','text','thinking','tool_use','tool_result')`
    : `('prompt','text')`;
  const { where, args: filterArgs } = filterSql(opts);
  if (opts.since) {
    where.push("m.ts >= ?");
    filterArgs.push(opts.since);
  }
  const args: (string | number)[] = [terms.join(" "), ...filterArgs, opts.limit ?? 100];

  return db()
    .prepare(
      `SELECT ${SESSION_COLS}, m.uuid, m.rowid AS block, m.kind, m.ts,
         snippet(messages_fts, 0, '${MARK_START}', '${MARK_END}', '…', 16) AS snippet
       FROM messages_fts
       JOIN messages m ON m.rowid = messages_fts.rowid
       JOIN sessions s ON s.id = m.session_id
       JOIN projects p ON p.id = s.project_id
       WHERE messages_fts MATCH ? AND m.kind IN ${kinds} ${where.map((w) => "AND " + w).join(" ")}
       ORDER BY bm25(messages_fts) LIMIT ?`
    )
    .all(...args) as SearchHit[];
}

export function stats() {
  const conn = db();
  const one = (sql: string) => (conn.prepare(sql).get() as { n: number }).n;
  const last = getMeta("lastIngest");
  return {
    projects: one("SELECT COUNT(*) AS n FROM projects"),
    sessions: one("SELECT COUNT(*) AS n FROM sessions"),
    messages: one("SELECT COUNT(*) AS n FROM messages"),
    lastIngest: last ? (JSON.parse(last) as { at: number; ms: number; errors: string[] }) : null,
  };
}

/** Logs the index read this session from, not counting its subagent logs. */
export function sessionLogFiles(id: string): string[] {
  return (db().prepare("SELECT path FROM files WHERE session_id = ?").all(id) as { path: string }[]).map((r) => r.path);
}

export type HandoffRow = { kind: string; text: string; tool_name: string | null; ts: number | null };

/** The main thread's prompts, replies and file-changing tool calls, in order, for a handoff note. */
export function handoffRows(id: string): HandoffRow[] {
  return db()
    .prepare(
      `SELECT kind, text, tool_name, ts FROM messages
       WHERE session_id = ? AND is_sidechain = 0
         AND (kind IN ('prompt','text') OR (kind = 'tool_use' AND tool_name IN ('Edit','MultiEdit','Write','NotebookEdit','${PATCH_TOOL}')))
       ORDER BY ts, rowid`
    )
    .all(id) as HandoffRow[];
}

/** Every block of a session with its text, in order, for a Markdown export. */
export function exportRows(id: string): ExportRow[] {
  return db()
    .prepare(
      `SELECT rowid, uuid, role, kind, tool_name, tool_use_id, is_error, is_sidechain, ts, text
       FROM messages WHERE session_id = ? ORDER BY ts, rowid`
    )
    .all(id) as ExportRow[];
}
