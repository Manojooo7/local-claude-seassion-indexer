import "server-only";
// The files view: which files sessions read or changed, and which sessions touched a file.
// Built from the tool calls already in the index (Read, Edit, MultiEdit, Write and the
// notebook tools, and Codex's apply_patch), so it needs no extra table and follows deletes
// and rescans.
import { db } from "./db";
import { recentSessions, type ListedSession } from "./queries";
import { CHANGE_TOOLS, PATCH_TOOL, TOUCH_TOOLS } from "../lib/file-path";

export type FileRow = {
  path: string;
  /** Sessions that read or changed the file. */
  sessions: number;
  /** Of those, sessions that changed it. */
  changed: number;
  last_at: number | null;
};
export type FileSession = ListedSession & { reads: number; edits: number; last_touch: number | null };
export type SessionFile = { path: string; reads: number; edits: number };

const list = (xs: readonly string[]) => xs.map((x) => `'${x}'`).join(",");
const CHANGE = list([...CHANGE_TOOLS, PATCH_TOOL]);

/**
 * Every call to a file tool with the path it names. Pretty-printed JSON is read with
 * json_extract; an input cut at the block limit falls back to tool_file_path (see db.ts),
 * which only ever sees its first 4 KB.
 */
const TOUCHES = `touches AS (
  SELECT m.session_id, m.tool_name, m.ts,
    CASE WHEN json_valid(m.text)
      THEN coalesce(json_extract(m.text, '$.file_path'), json_extract(m.text, '$.notebook_path'))
      ELSE tool_file_path(substr(m.text, 1, 4096)) END AS path
  FROM messages m JOIN sessions s ON s.id = m.session_id
  WHERE m.tool_name IN (${list(TOUCH_TOOLS)}) AND m.kind = 'tool_use' %WHERE%
  UNION ALL
  -- Codex changes files with one patch per call, which can touch several files. Its paths
  -- are usually relative to the session's folder.
  SELECT m.session_id, m.tool_name, m.ts, resolve_in(p.cwd, pf.value) AS path
  FROM messages m JOIN sessions s ON s.id = m.session_id JOIN projects p ON p.id = s.project_id,
    json_each(patch_files(m.text)) pf
  WHERE m.tool_name = '${PATCH_TOOL}' AND m.kind = 'tool_use' %WHERE%
)`;

const likeContains = (text: string) => `%${text.replace(/[\\%_]/g, (c) => "\\" + c)}%`;

/**
 * Files that sessions touched, most recently touched first. `text` keeps paths containing
 * it (case-insensitive); `projectId` keeps one project's sessions. `total` counts every
 * matching file, past the limit too.
 */
export function touchedFiles(
  opts: { text?: string; projectId?: string; limit?: number } = {}
): { files: FileRow[]; total: number } {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (opts.projectId) {
    where.push("AND s.project_id = ?");
    args.push(opts.projectId, opts.projectId); // once for each half of TOUCHES
  }
  const text = opts.text?.trim();
  const having = text ? "WHERE path LIKE ? ESCAPE '\\'" : "WHERE path IS NOT NULL AND path != ''";
  if (text) args.push(likeContains(text));
  const files = db()
    .prepare(
      `WITH ${TOUCHES.replaceAll("%WHERE%", where.join(" "))}
       SELECT path, COUNT(DISTINCT session_id) AS sessions,
         COUNT(DISTINCT CASE WHEN tool_name IN (${CHANGE}) THEN session_id END) AS changed,
         MAX(ts) AS last_at
       FROM touches ${having} GROUP BY path`
    )
    .all(...args) as FileRow[];
  files.sort((a, b) => (b.last_at ?? 0) - (a.last_at ?? 0) || a.path.localeCompare(b.path));
  return { files: files.slice(0, opts.limit ?? 500), total: files.length };
}

/** Every session that read or changed exactly this path, most recent first. */
export function fileSessions(path: string): FileSession[] {
  const counts = db()
    .prepare(
      `WITH ${TOUCHES.replaceAll("%WHERE%", "")}
       SELECT session_id AS id,
         SUM(tool_name NOT IN (${CHANGE})) AS reads, SUM(tool_name IN (${CHANGE})) AS edits, MAX(ts) AS last_touch
       FROM touches WHERE path = ? GROUP BY session_id`
    )
    .all(path) as { id: string; reads: number; edits: number; last_touch: number | null }[];
  if (!counts.length) return [];
  const byId = new Map(counts.map((c) => [c.id, c]));
  return recentSessions(counts.length, undefined, {
    where: ["s.id IN (SELECT value FROM json_each(?))"],
    args: [JSON.stringify(counts.map((c) => c.id))],
  }).map((s) => {
    const c = byId.get(s.id)!;
    return { ...s, reads: c.reads, edits: c.edits, last_touch: c.last_touch };
  });
}

/** The files one session read or changed, changed ones first, then by path. */
export function sessionFiles(sessionId: string): SessionFile[] {
  return db()
    .prepare(
      `WITH ${TOUCHES.replaceAll("%WHERE%", "AND m.session_id = ?")}
       SELECT path, SUM(tool_name NOT IN (${CHANGE})) AS reads, SUM(tool_name IN (${CHANGE})) AS edits
       FROM touches WHERE path IS NOT NULL AND path != '' GROUP BY path
       ORDER BY edits > 0 DESC, path`
    )
    .all(sessionId, sessionId) as SessionFile[];
}
