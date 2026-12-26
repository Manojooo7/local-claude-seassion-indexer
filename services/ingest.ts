import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { db, getMeta, setMeta } from "./db";
import { readConfig, detectSource, type Source } from "./config";
import { parseLine, type ParsedLine, type Usage } from "../lib/parser";
import { codexSessionId, isCodexLog, parseCodexLine } from "../lib/codex-parser";
import type { AgentId } from "../lib/agents";

export type IngestResult = {
  sources: number;
  filesSeen: number;
  filesRead: number;
  linesRead: number;
  badLines: number;
  sessionsTouched: number;
  ms: number;
  errors: string[];
};

/** Bytes read per batch. Each batch is parsed, stored and committed before the next one. */
const READ_CHUNK = 1024 * 1024;
/** `files.mtime_ms` of a file whose scan has not finished yet; never matches a real mtime. */
const IN_PROGRESS = -1;
const yieldToEventLoop = () => new Promise<void>((r) => setImmediate(r));
const g = globalThis as unknown as { __ingestRunning?: Promise<IngestResult> };

/** Runs one ingest at a time; concurrent callers share the running one. */
export function ingestAll(): Promise<IngestResult> {
  if (!g.__ingestRunning) {
    g.__ingestRunning = Promise.resolve()
      .then(runIngest)
      .finally(() => {
        g.__ingestRunning = undefined;
      });
  }
  return g.__ingestRunning;
}

/** Resolves once no scan is running, so a delete cannot race with a scan writing the same rows. */
export async function ingestIdle(): Promise<void> {
  while (g.__ingestRunning) await g.__ingestRunning.catch(() => undefined);
}

/**
 * Bumped when the index starts keeping something new from lines it has already read. The next
 * scan then reads every log again from the start; rows already stored are kept as they are.
 * 1: token usage per response, for the stats page.
 */
export const INDEX_VERSION = 1;

/** Mark every indexed file as unread if the index was built before INDEX_VERSION. */
function upgradeIndex() {
  const conn = db();
  if (Number(getMeta("indexVersion") ?? 0) >= INDEX_VERSION) return;
  conn.transaction(() => {
    conn.prepare("UPDATE files SET byte_offset = 0, bad_lines = 0, mtime_ms = ?").run(IN_PROGRESS);
    setMeta("indexVersion", String(INDEX_VERSION));
  })();
}

async function runIngest(): Promise<IngestResult> {
  const started = Date.now();
  upgradeIndex();
  const cfg = readConfig();
  const result: IngestResult = {
    sources: 0,
    filesSeen: 0,
    filesRead: 0,
    linesRead: 0,
    badLines: 0,
    sessionsTouched: 0,
    ms: 0,
    errors: [],
  };
  const touched = new Set<string>();

  for (const src of cfg.sources.filter((s) => s.enabled)) {
    result.sources++;
    const found = detectSource(src.path);
    if (found.kind === "missing" || found.kind === "not-a-folder") {
      result.errors.push(`${src.label}: ${src.path} is ${found.kind === "missing" ? "missing" : "not a folder"}`);
      continue;
    }
    for (const dir of found.dirs) {
      let entries: fs.Dirent[] = [];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch (e) {
        result.errors.push(`${dir}: ${(e as Error).message}`);
        continue;
      }
      const jobs: FileJob[] = [];
      if (found.agent === "codex") {
        // One rollout file per session, named rollout-<time>-<session id>.jsonl. A Codex
        // subagent writes a rollout of its own, so it is listed as a session of its own.
        for (const e of entries) {
          const sessionId = e.isFile() && isCodexLog(e.name) ? codexSessionId(e.name) : undefined;
          if (sessionId) jobs.push({ file: path.join(dir, e.name), sessionId, subagent: false, agent: "codex" });
        }
      } else {
        for (const e of entries) {
          if (e.isFile() && e.name.endsWith(".jsonl")) {
            // The file name is the session id; the file is the session.
            jobs.push({ file: path.join(dir, e.name), sessionId: path.basename(e.name, ".jsonl"), subagent: false, agent: "claude" });
          } else if (e.isDirectory()) {
            // Subagent logs live next to the session: <sessionId>/subagents/*.jsonl
            // (also accept .jsonl directly in <sessionId>/). They belong to that session.
            for (const f of subagentFiles(path.join(dir, e.name))) {
              jobs.push({ file: f, sessionId: e.name, subagent: true, agent: "claude" });
            }
          }
        }
      }
      for (const job of jobs) {
        result.filesSeen++;
        try {
          await ingestFile(src, job, dir, result, touched);
          // Give the server a chance to answer requests between files during a long first scan.
          await yieldToEventLoop();
        } catch (e) {
          result.errors.push(`${path.basename(job.file)}: ${(e as Error).message}`);
        }
      }
    }
  }

  refreshStats([...touched]);
  result.sessionsTouched = touched.size;
  result.ms = Date.now() - started;
  setMeta("lastIngest", JSON.stringify({ at: Date.now(), ...result }));
  return result;
}

type FileJob = { file: string; sessionId: string; subagent: boolean; agent: AgentId };

function subagentFiles(sessionDir: string): string[] {
  const out: string[] = [];
  for (const sub of [sessionDir, path.join(sessionDir, "subagents")]) {
    let names: string[] = [];
    try {
      names = fs.readdirSync(sub);
    } catch {
      continue;
    }
    for (const n of names) if (n.endsWith(".jsonl")) out.push(path.join(sub, n));
  }
  return out;
}

type FileRow = { size: number; mtime_ms: number; byte_offset: number; bad_lines: number };

async function ingestFile(src: Source, job: FileJob, projectDir: string, result: IngestResult, touched: Set<string>) {
  const { file, sessionId } = job;
  const conn = db();
  // Deleted by the user: leave it out of the index even though the log is still there.
  if (conn.prepare("SELECT 1 FROM deleted_sessions WHERE id = ?").get(sessionId)) return;
  const st = fs.statSync(file);
  const mtime = Math.floor(st.mtimeMs);
  const row = conn.prepare("SELECT size, mtime_ms, byte_offset, bad_lines FROM files WHERE path = ?").get(file) as
    | FileRow
    | undefined;

  if (row && row.size === st.size && row.mtime_ms === mtime) return; // unchanged
  // .jsonl normally only grows. If it shrank it was rewritten: read it again from the start.
  let offset = row && st.size >= row.byte_offset ? row.byte_offset : 0;
  let bad = offset === 0 ? 0 : row?.bad_lines ?? 0;
  if (offset >= st.size) {
    conn.prepare("UPDATE files SET size = ?, mtime_ms = ? WHERE path = ?").run(st.size, mtime, file);
    return;
  }

  result.filesRead++;
  const ctx = new SessionWriter(sessionId, projectDir, job.subagent, job.agent);
  const parse = job.agent === "codex" ? (l: string) => parseCodexLine(l, sessionId) : parseLine;
  const saveFile = conn.prepare(
    `INSERT INTO files(path, source_id, session_id, size, mtime_ms, byte_offset, bad_lines)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(path) DO UPDATE SET source_id = excluded.source_id, session_id = excluded.session_id,
       size = excluded.size, mtime_ms = excluded.mtime_ms, byte_offset = excluded.byte_offset, bad_lines = excluded.bad_lines`
  );

  /**
   * Store a batch of complete lines together with how far the file has been read, in one
   * transaction. Until the file is finished its mtime is saved as IN_PROGRESS, so a scan that
   * stops partway (crash, quit, read error) leaves a row the next scan treats as changed and
   * resumes from `byte_offset`; the lines and the offset can never disagree.
   */
  const commit = (lines: string[], upTo: number, mtimeMs: number) => {
    let read = 0;
    let badHere = 0;
    conn.transaction(() => {
      for (const line of lines) {
        if (!line.trim()) continue;
        read++;
        const p = parse(line);
        if (p) ctx.write(p);
        else badHere++;
      }
      saveFile.run(file, src.id, sessionId, st.size, mtimeMs, upTo, bad + badHere);
    })();
    // Count only once the transaction has committed, so a failed batch is not counted.
    bad += badHere;
    result.linesRead += read;
    result.badLines += badHere;
    offset = upTo;
  };

  const fd = fs.openSync(file, "r");
  try {
    // Bytes after the last newline seen so far: the start of a line still being read.
    // Kept as raw bytes, so a UTF-8 character split across two reads is decoded whole.
    let tail: Buffer[] = [];
    let pos = offset;
    while (pos < st.size) {
      const buf = Buffer.allocUnsafe(Math.min(READ_CHUNK, st.size - pos));
      const n = fs.readSync(fd, buf, 0, buf.length, pos);
      if (n <= 0) break;
      pos += n;
      const chunk = buf.subarray(0, n);
      const nl = chunk.lastIndexOf(0x0a);
      if (nl === -1) {
        tail.push(chunk); // one very long line: keep collecting it
      } else {
        const complete = Buffer.concat([...tail, chunk.subarray(0, nl)]);
        tail = [chunk.subarray(nl + 1)];
        commit(complete.toString("utf8").split("\n"), pos - (n - nl - 1), IN_PROGRESS);
      }
      // A big log can take seconds to index: let the server answer requests between batches.
      if (pos < st.size) await yieldToEventLoop();
    }
    // Last line without a trailing newline: keep it only if it is complete JSON,
    // otherwise Claude Code is probably still writing it and we pick it up next time.
    const last = Buffer.concat(tail).toString("utf8");
    if (last.trim() && parse(last)) commit([last], st.size, mtime);
    else saveFile.run(file, src.id, sessionId, st.size, mtime, offset, bad);
  } finally {
    fs.closeSync(fd);
  }

  if (ctx.used) touched.add(sessionId);
}

/** Writes parsed lines for one session file, creating the project and session rows on demand. */
class SessionWriter {
  used = false;
  private ensured = false;
  /** The model of the current turn, for Codex token counts, which don't name it. */
  private model: string | null = null;
  /** `subagent`: lines come from a subagent log, so they are always side-chain messages. */
  constructor(
    private sessionId: string,
    private folder: string,
    private subagent = false,
    private agent: AgentId = "claude"
  ) {}

  write(p: ParsedLine) {
    const conn = db();
    if (p.type === "skip") return;

    // A subagent's own title or summary must not replace the session's.
    if (this.subagent && (p.type === "title" || p.type === "summary")) return;
    if (p.type === "title") {
      this.ensure();
      conn.prepare("UPDATE sessions SET ai_title = ? WHERE id = ?").run(p.title, this.sessionId);
      return;
    }
    if (p.type === "summary") {
      this.ensure();
      conn.prepare("UPDATE sessions SET summary = ? WHERE id = ?").run(p.summary, this.sessionId);
      return;
    }
    if (p.type === "context") {
      if (p.model) this.model = p.model;
      this.ensure(p.cwd, p.gitBranch);
      return;
    }
    if (p.type === "usage") {
      this.ensure();
      this.saveUsage(p.usage, p.ts, p.isSidechain);
      return;
    }

    this.ensure(p.cwd, p.gitBranch);
    const ins = conn.prepare(
      `INSERT OR IGNORE INTO messages(id, uuid, session_id, parent_uuid, role, kind, text, tool_name, tool_use_id, is_error, is_sidechain, ts)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const b of p.blocks) {
      // Unique per session, so a resumed session keeps its full context and
      // the same file found in two sources is stored once.
      ins.run(
        `${this.sessionId}:${p.uuid}:${b.index}`,
        p.uuid,
        this.sessionId,
        p.parentUuid,
        p.role,
        b.kind,
        b.text,
        b.toolName ?? null,
        b.toolUseId ?? null,
        b.isError ? 1 : 0,
        p.isSidechain || this.subagent ? 1 : 0,
        p.ts
      );
    }
    if (p.usage) this.saveUsage(p.usage, p.ts, p.isSidechain);
  }

  /**
   * One row per response. Its lines repeat the same usage, and a line written while the reply
   * was still streaming can carry lower counts, so the largest value of each count is kept.
   */
  private saveUsage(u: Usage, ts: number | null, isSidechain: boolean) {
    db()
      .prepare(
        `INSERT INTO usage(session_id, message_id, model, ts, is_sidechain, input_tokens, output_tokens, cache_write_tokens, cache_read_tokens)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(session_id, message_id) DO UPDATE SET
           model = COALESCE(usage.model, excluded.model),
           ts = COALESCE(usage.ts, excluded.ts),
           input_tokens = MAX(usage.input_tokens, excluded.input_tokens),
           output_tokens = MAX(usage.output_tokens, excluded.output_tokens),
           cache_write_tokens = MAX(usage.cache_write_tokens, excluded.cache_write_tokens),
           cache_read_tokens = MAX(usage.cache_read_tokens, excluded.cache_read_tokens)`
      )
      .run(
        this.sessionId,
        u.messageId,
        u.model ?? this.model,
        ts,
        isSidechain || this.subagent ? 1 : 0,
        u.input,
        u.output,
        u.cacheWrite,
        u.cacheRead
      );
  }

  /**
   * Make sure the session row exists. The project comes from the first `cwd` seen;
   * until one appears, the folder name is decoded as a best guess.
   */
  private ensure(cwd?: string, branch?: string) {
    this.used = true;
    const conn = db();
    if (this.ensured && !cwd) return;

    const existing = conn.prepare("SELECT project_id, git_branch FROM sessions WHERE id = ?").get(this.sessionId) as
      | { project_id: string; git_branch: string | null }
      | undefined;
    const guessed = existing && conn.prepare("SELECT cwd FROM projects WHERE id = ?").get(existing.project_id) as
      | { cwd: string }
      | undefined;
    const projectIsGuess = guessed?.cwd.startsWith("?");

    if (existing && !(cwd && projectIsGuess)) {
      if (branch && !existing.git_branch) {
        conn.prepare("UPDATE sessions SET git_branch = ? WHERE id = ?").run(branch, this.sessionId);
      }
      this.ensured = true;
      return;
    }

    const realCwd = cwd ?? "?" + guessCwd(this.folder);
    const projectId = crypto.createHash("sha1").update(realCwd).digest("hex").slice(0, 12);
    conn
      .prepare("INSERT OR IGNORE INTO projects(id, cwd, name) VALUES (?, ?, ?)")
      .run(projectId, realCwd, path.basename(realCwd.replace(/^\?/, "")) || realCwd);
    if (existing) {
      conn.prepare("UPDATE sessions SET project_id = ? WHERE id = ?").run(projectId, this.sessionId);
    } else {
      conn
        .prepare("INSERT INTO sessions(id, project_id, git_branch, agent) VALUES (?, ?, ?, ?)")
        .run(this.sessionId, projectId, branch ?? null, this.agent);
    }
    this.ensured = true;
  }
}

/** "-Users-me-code-app" → "/Users/me/code/app". Lossy (dashes in names), so only a fallback. */
function guessCwd(folder: string): string {
  const base = path.basename(folder);
  return base.startsWith("-") ? base.replace(/-/g, "/") : base;
}

/** Recompute titles, counts and times for the sessions that changed, then their projects. */
function refreshStats(sessionIds: string[]) {
  if (!sessionIds.length) return;
  const conn = db();
  const upd = conn.prepare(`
    UPDATE sessions SET
      started_at    = (SELECT MIN(ts) FROM messages WHERE session_id = @id),
      ended_at      = (SELECT MAX(ts) FROM messages WHERE session_id = @id),
      message_count = (SELECT COUNT(DISTINCT uuid) FROM messages WHERE session_id = @id AND kind IN ('prompt','text') AND is_sidechain = 0),
      prompt_count  = (SELECT COUNT(DISTINCT uuid) FROM messages WHERE session_id = @id AND kind = 'prompt' AND is_sidechain = 0),
      title = COALESCE(ai_title, summary,
        (SELECT substr(text, 1, 140) FROM messages
          WHERE session_id = @id AND kind = 'prompt' AND is_sidechain = 0 ORDER BY ts, rowid LIMIT 1))
    WHERE id = @id`);
  conn.transaction(() => {
    for (const id of sessionIds) upd.run({ id });
    conn.exec(`
      UPDATE projects SET last_activity = (SELECT MAX(ended_at) FROM sessions WHERE project_id = projects.id);
      DELETE FROM sessions WHERE message_count = 0 AND NOT EXISTS (SELECT 1 FROM messages WHERE session_id = sessions.id);
      DELETE FROM usage WHERE NOT EXISTS (SELECT 1 FROM sessions WHERE id = usage.session_id);
      DELETE FROM projects WHERE NOT EXISTS (SELECT 1 FROM sessions WHERE project_id = projects.id);
    `);
  })();
}
