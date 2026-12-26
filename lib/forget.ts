// Explicit deletes from the index. The index is a backup, so nothing here runs on its own:
// each function is called only after the user confirms in the UI. Original .jsonl logs are
// never touched; only rows in index.db are removed.
import path from "node:path";
import { db, getMeta, setMeta } from "./db";
import { readConfig, type Source } from "./config";

export type DeletedSession = { id: string; title: string | null; project_name: string | null; deleted_at: number };
/** `sessions`: indexed only from this folder (what Forget removes). `shared`: also in another folder (kept). */
export type RemovedSource = { id: string; label: string; path: string; sessions: number; shared: number };

/** Drop projects that no longer have any session. */
function pruneProjects() {
  db().exec("DELETE FROM projects WHERE NOT EXISTS (SELECT 1 FROM sessions WHERE project_id = projects.id)");
}

function refreshProjectActivity() {
  db().exec("UPDATE projects SET last_activity = (SELECT MAX(ended_at) FROM sessions WHERE project_id = projects.id)");
}

/**
 * Remove one session (its messages and subagent messages) from the index and remember that it
 * was deleted, so later scans skip its log while the file still exists. Returns false if the
 * session was not in the index.
 */
export function deleteSession(id: string): boolean {
  const conn = db();
  return conn.transaction(() => {
    const s = conn
      .prepare("SELECT s.title, p.name AS project_name FROM sessions s JOIN projects p ON p.id = s.project_id WHERE s.id = ?")
      .get(id) as { title: string | null; project_name: string } | undefined;
    if (!s) return false;
    conn
      .prepare(
        `INSERT INTO deleted_sessions(id, title, project_name, deleted_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET title = excluded.title, project_name = excluded.project_name, deleted_at = excluded.deleted_at`
      )
      .run(id, s.title, s.project_name, Date.now());
    conn.prepare("DELETE FROM messages WHERE session_id = ?").run(id);
    conn.prepare("DELETE FROM usage WHERE session_id = ?").run(id);
    conn.prepare("DELETE FROM sessions WHERE id = ?").run(id);
    // Forget how far its files were read, so a restore reads them again from the start.
    conn.prepare("DELETE FROM files WHERE session_id = ?").run(id);
    pruneProjects();
    refreshProjectActivity();
    return true;
  })();
}

/** Sessions deleted from the index, newest first. */
export function deletedSessions(): DeletedSession[] {
  return db().prepare("SELECT * FROM deleted_sessions ORDER BY deleted_at DESC").all() as DeletedSession[];
}

/** Let the next scan index this session again, if its log still exists. */
export function restoreSession(id: string): boolean {
  return db().prepare("DELETE FROM deleted_sessions WHERE id = ?").run(id).changes > 0;
}

/** Remember a folder's label and path when it is removed in Settings, to show it in the list of removed folders. */
export function rememberRemovedSource(src: Source) {
  const all = removedSourceInfo();
  all[src.id] = { label: src.label, path: src.path };
  setMeta("removedSources", JSON.stringify(all));
}

function removedSourceInfo(): Record<string, { label: string; path: string }> {
  try {
    return JSON.parse(getMeta("removedSources") ?? "{}");
  } catch {
    return {};
  }
}

/** Folders no longer in Settings whose sessions are still in the index. */
export function removedSources(): RemovedSource[] {
  const configured = new Set(readConfig().sources.map((s) => s.id));
  const info = removedSourceInfo();
  const rows = db()
    .prepare(
      `SELECT f.source_id AS id, MIN(f.path) AS sample,
         COUNT(DISTINCT CASE WHEN NOT EXISTS (
           SELECT 1 FROM files o WHERE o.session_id = f.session_id AND o.source_id <> f.source_id
         ) THEN f.session_id END) AS sessions,
         COUNT(DISTINCT f.session_id) AS total
       FROM files f JOIN sessions s ON s.id = f.session_id GROUP BY f.source_id`
    )
    .all() as { id: string; sessions: number; total: number; sample: string }[];
  return rows
    .filter((r) => !configured.has(r.id))
    .map((r) => ({
      id: r.id,
      sessions: r.sessions,
      shared: r.total - r.sessions,
      label: info[r.id]?.label ?? "Removed folder",
      // Without a saved path, the folder that holds the logs is a fair stand-in.
      path: info[r.id]?.path ?? path.dirname(path.dirname(r.sample)),
    }));
}

/**
 * Remove from the index every session that was read only from this folder. A session also
 * found in another folder stays, because that folder still backs it up. Refuses a folder
 * that is still configured. Returns the number of sessions removed.
 */
export function forgetSource(sourceId: string): number {
  if (readConfig().sources.some((s) => s.id === sourceId)) {
    throw new Error("Remove the folder in Settings before forgetting its sessions.");
  }
  const conn = db();
  return conn.transaction(() => {
    const ids = (
      conn
        .prepare(
          `SELECT DISTINCT session_id AS id FROM files f WHERE source_id = ? AND session_id IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM files o WHERE o.session_id = f.session_id AND o.source_id <> f.source_id)`
        )
        .all(sourceId) as { id: string }[]
    ).map((r) => r.id);
    const delMessages = conn.prepare("DELETE FROM messages WHERE session_id = ?");
    const delUsage = conn.prepare("DELETE FROM usage WHERE session_id = ?");
    const delSession = conn.prepare("DELETE FROM sessions WHERE id = ?");
    let removed = 0;
    for (const id of ids) {
      delMessages.run(id);
      delUsage.run(id);
      removed += delSession.run(id).changes;
    }
    conn.prepare("DELETE FROM files WHERE source_id = ?").run(sourceId);
    pruneProjects();
    refreshProjectActivity();
    const info = removedSourceInfo();
    delete info[sourceId];
    setMeta("removedSources", JSON.stringify(info));
    return removed;
  })();
}
