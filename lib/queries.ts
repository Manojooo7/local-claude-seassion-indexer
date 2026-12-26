import "server-only";
import { db, getMeta } from "./db";
import type { OutlineRow } from "./turns";
import type { ExportRow } from "./export";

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
};
const SESSION_COLS = `s.id, s.project_id, p.name AS project_name, p.cwd AS project_cwd, s.title, s.git_branch,
  s.started_at, s.ended_at, s.message_count, s.prompt_count`;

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

export function recentSessions(limit = 50, projectId?: string): SessionRow[] {
  const where = projectId ? "WHERE s.project_id = ?" : "";
  const args = projectId ? [projectId, limit] : [limit];
  return db()
    .prepare(
      `SELECT ${SESSION_COLS} FROM sessions s JOIN projects p ON p.id = s.project_id
       ${where} ORDER BY s.ended_at DESC NULLS LAST LIMIT ?`
    )
    .all(...args) as SessionRow[];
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

import { MARK_START, MARK_END } from "./markers";
export { MARK_START, MARK_END };

/**
 * Full-text search. Each word is quoted, so FTS syntax in user input is treated as plain text;
 * a trailing * on a word keeps prefix matching.
 */
export function search(q: string, opts: { projectId?: string; includeTools?: boolean; limit?: number } = {}): SearchHit[] {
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
  const args: (string | number)[] = [terms.join(" ")];
  let extra = "";
  if (opts.projectId) {
    extra = "AND s.project_id = ?";
    args.push(opts.projectId);
  }
  args.push(opts.limit ?? 100);

  return db()
    .prepare(
      `SELECT ${SESSION_COLS}, m.uuid, m.rowid AS block, m.kind, m.ts,
         snippet(messages_fts, 0, '${MARK_START}', '${MARK_END}', '…', 16) AS snippet
       FROM messages_fts
       JOIN messages m ON m.rowid = messages_fts.rowid
       JOIN sessions s ON s.id = m.session_id
       JOIN projects p ON p.id = s.project_id
       WHERE messages_fts MATCH ? AND m.kind IN ${kinds} ${extra}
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
         AND (kind IN ('prompt','text') OR (kind = 'tool_use' AND tool_name IN ('Edit','MultiEdit','Write','NotebookEdit')))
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
