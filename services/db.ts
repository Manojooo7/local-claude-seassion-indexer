import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { dataHome } from "./config";
import { patchFiles, resolveIn, toolFilePath } from "../lib/file-path";

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS projects (
  id            TEXT PRIMARY KEY,      -- short hash of cwd
  cwd           TEXT NOT NULL,
  name          TEXT NOT NULL,
  last_activity INTEGER
);

CREATE TABLE IF NOT EXISTS sessions (
  id            TEXT PRIMARY KEY,      -- the tool's own session ID
  project_id    TEXT NOT NULL REFERENCES projects(id),
  agent         TEXT NOT NULL DEFAULT 'claude', -- the tool that wrote the log: claude | codex
  title         TEXT,
  ai_title      TEXT,
  summary       TEXT,
  git_branch    TEXT,
  started_at    INTEGER,
  ended_at      INTEGER,
  message_count INTEGER NOT NULL DEFAULT 0,
  prompt_count  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS sessions_project ON sessions(project_id, ended_at DESC);
CREATE INDEX IF NOT EXISTS sessions_ended ON sessions(ended_at DESC);

-- One row per content block (text, thinking, tool_use, tool_result).
CREATE TABLE IF NOT EXISTS messages (
  rowid        INTEGER PRIMARY KEY,
  id           TEXT NOT NULL UNIQUE,   -- <uuid>:<block index>
  uuid         TEXT NOT NULL,
  session_id   TEXT NOT NULL,
  parent_uuid  TEXT,
  role         TEXT NOT NULL,          -- user | assistant | system
  kind         TEXT NOT NULL,          -- prompt | text | thinking | tool_use | tool_result | meta
  text         TEXT NOT NULL DEFAULT '',
  tool_name    TEXT,
  tool_use_id  TEXT,
  is_error     INTEGER NOT NULL DEFAULT 0,
  is_sidechain INTEGER NOT NULL DEFAULT 0,
  ts           INTEGER
);
CREATE INDEX IF NOT EXISTS messages_session ON messages(session_id, ts, rowid);
-- Tool calls by tool, for the search filters (tool used, file changed).
CREATE INDEX IF NOT EXISTS messages_tool ON messages(tool_name, session_id) WHERE tool_name IS NOT NULL;

CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(
  text, content='messages', content_rowid='rowid', tokenize='unicode61'
);
CREATE TRIGGER IF NOT EXISTS messages_ai AFTER INSERT ON messages BEGIN
  INSERT INTO messages_fts(rowid, text) VALUES (new.rowid, new.text);
END;
CREATE TRIGGER IF NOT EXISTS messages_ad AFTER DELETE ON messages BEGIN
  INSERT INTO messages_fts(messages_fts, rowid, text) VALUES ('delete', old.rowid, old.text);
END;

-- Ingest bookkeeping: how far into each .jsonl we have read.
CREATE TABLE IF NOT EXISTS files (
  path        TEXT PRIMARY KEY,
  source_id   TEXT NOT NULL,
  session_id  TEXT,
  size        INTEGER NOT NULL,
  mtime_ms    INTEGER NOT NULL,
  byte_offset INTEGER NOT NULL,
  bad_lines   INTEGER NOT NULL DEFAULT 0
);

-- Tokens per API response, for the stats page. One row per response: Claude Code writes a
-- line per content block, each repeating the response's message id and usage.
CREATE TABLE IF NOT EXISTS usage (
  session_id   TEXT NOT NULL,
  message_id   TEXT NOT NULL,
  model        TEXT,
  ts           INTEGER,
  is_sidechain INTEGER NOT NULL DEFAULT 0,
  input_tokens       INTEGER NOT NULL DEFAULT 0,
  output_tokens      INTEGER NOT NULL DEFAULT 0,
  cache_write_tokens INTEGER NOT NULL DEFAULT 0,
  cache_read_tokens  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (session_id, message_id)
);
CREATE INDEX IF NOT EXISTS usage_ts ON usage(ts);

CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);

-- Sessions the user deleted from the index. Scans skip their logs, so they stay deleted
-- while the .jsonl files still exist, until the user restores them.
CREATE TABLE IF NOT EXISTS deleted_sessions (
  id           TEXT PRIMARY KEY,
  title        TEXT,
  project_name TEXT,
  deleted_at   INTEGER NOT NULL
);

-- What the user adds to a session: a star, tags and a note. Keyed by session ID with no
-- foreign key, so they outlive a rescan, a delete and restore, or a forgotten folder that
-- is added back. Queries join them to sessions, so marks of sessions not in the index are
-- never shown.
CREATE TABLE IF NOT EXISTS session_marks (
  session_id TEXT PRIMARY KEY,
  starred    INTEGER NOT NULL DEFAULT 0,
  note       TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS session_tags (
  session_id TEXT NOT NULL,
  tag        TEXT NOT NULL,
  PRIMARY KEY (session_id, tag)
);
CREATE INDEX IF NOT EXISTS session_tags_tag ON session_tags(tag);
`;

const g = globalThis as unknown as { __sessiondexDb?: Database.Database };

/** One shared connection per process (survives Next.js hot reloads). */
export function db(): Database.Database {
  if (!g.__sessiondexDb) {
    fs.mkdirSync(dataHome(), { recursive: true });
    const conn = new Database(path.join(dataHome(), "index.db"));
    conn.exec(SCHEMA);
    migrate(conn);
    // The file a tool input names, for inputs cut at the block limit that json_extract can't read.
    conn.function("tool_file_path", { deterministic: true }, (t: unknown) =>
      typeof t === "string" ? (toolFilePath(t) ?? null) : null
    );
    // The files a Codex patch names, as a JSON array for json_each.
    conn.function("patch_files", { deterministic: true }, (t: unknown) =>
      JSON.stringify(typeof t === "string" ? patchFiles(t) : [])
    );
    conn.function("resolve_in", { deterministic: true }, (cwd: unknown, p: unknown) =>
      typeof p === "string" ? resolveIn(typeof cwd === "string" ? cwd : "", p) : null
    );
    g.__sessiondexDb = conn;
  }
  return g.__sessiondexDb;
}

/** Columns added after a table was first created. CREATE TABLE IF NOT EXISTS leaves old tables as they were. */
function migrate(conn: Database.Database) {
  const has = (table: string, col: string) =>
    (conn.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some((c) => c.name === col);
  // Every session indexed before Codex support came from Claude Code.
  if (!has("sessions", "agent")) conn.exec("ALTER TABLE sessions ADD COLUMN agent TEXT NOT NULL DEFAULT 'claude'");
}

export function getMeta(key: string): string | undefined {
  const row = db().prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value;
}

export function setMeta(key: string, value: string) {
  db().prepare("INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}
