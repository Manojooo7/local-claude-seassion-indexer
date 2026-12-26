// Deleting a session and forgetting a removed folder, against a copy of fixtures/.
import { test, beforeAll, afterAll } from "vitest";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sessiondex-forget-"));
const home = path.join(tmp, "data");
const logs = path.join(tmp, "logs");
process.env.SESSIONDEX_HOME = home; // must be set before the modules below are loaded

const STRIPE = "11111111-aaaa-4aaa-8aaa-000000000001"; // in projects/ and in backup/
const BLOG = "22222222-bbbb-4bbb-8bbb-000000000002"; // only in projects/
const blogFile = () => path.join(logs, "projects", "-Users-demo-code-blog", `${BLOG}.jsonl`);

let ingestAll: typeof import("../../services/ingest").ingestAll;
let db: typeof import("../../services/db").db;
let cfg: typeof import("../../services/config");
let forget: typeof import("../../services/forget");

beforeAll(async () => {
  fs.cpSync(path.resolve("fixtures"), logs, { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(
    path.join(home, "config.json"),
    JSON.stringify({
      sources: [
        { id: "a", label: "Projects", path: path.join(logs, "projects"), enabled: true },
        { id: "b", label: "Backup", path: path.join(logs, "backup"), enabled: true },
      ],
      redactSecrets: true,
      autoScanSeconds: 0,
    })
  );
  ({ ingestAll } = await import("../../services/ingest"));
  ({ db } = await import("../../services/db"));
  cfg = await import("../../services/config");
  forget = await import("../../services/forget");
  await ingestAll();
});
afterAll(() => {
  db().close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const one = <T = Record<string, unknown>>(sql: string, ...args: unknown[]) => db().prepare(sql).get(...args) as T;
const count = (sql: string, ...args: unknown[]) => one<{ n: number }>(sql, ...args).n;
const hash = (f: string) => crypto.createHash("sha1").update(fs.readFileSync(f)).digest("hex");

/** Remove a source from config.json the way Settings does. */
function removeSource(id: string) {
  const c = cfg.readConfig();
  const src = c.sources.find((s) => s.id === id)!;
  forget.rememberRemovedSource(src);
  c.sources = c.sources.filter((s) => s.id !== id);
  cfg.writeConfig(c);
}

test("deleting a session removes it, its search results and its empty project, not its log", () => {
  const before = hash(blogFile());
  assert.equal(count("SELECT COUNT(*) AS n FROM messages_fts WHERE messages_fts MATCH 'RSS'"), 2);

  assert.equal(forget.deleteSession(BLOG), true);

  assert.equal(count("SELECT COUNT(*) AS n FROM sessions WHERE id = ?", BLOG), 0);
  assert.equal(count("SELECT COUNT(*) AS n FROM messages WHERE session_id = ?", BLOG), 0);
  assert.equal(count("SELECT COUNT(*) AS n FROM messages_fts WHERE messages_fts MATCH 'RSS'"), 0);
  assert.equal(count("SELECT COUNT(*) AS n FROM projects WHERE name = 'blog'"), 0, "the project had no other session");
  assert.equal(hash(blogFile()), before, "the .jsonl log is untouched");

  const [d] = forget.deletedSessions();
  assert.equal(d.id, BLOG);
  assert.equal(d.title, "RSS feed for blog");
  assert.equal(d.project_name, "blog");
  assert.equal(forget.deleteSession("no-such-session"), false);
});

test("a deleted session does not come back on rescan, even when its log grows", async () => {
  await ingestAll();
  assert.equal(count("SELECT COUNT(*) AS n FROM sessions WHERE id = ?", BLOG), 0);

  const line = JSON.stringify({
    type: "user",
    uuid: "blog-after-delete",
    sessionId: BLOG,
    timestamp: "2026-12-01T16:00:00Z",
    cwd: "/Users/demo/code/blog",
    message: { role: "user", content: "One more thing" },
  });
  fs.appendFileSync(blogFile(), "\n" + line + "\n");
  await ingestAll();
  assert.equal(count("SELECT COUNT(*) AS n FROM sessions WHERE id = ?", BLOG), 0);
  assert.equal(count("SELECT COUNT(*) AS n FROM messages WHERE session_id = ?", BLOG), 0);
});

test("restoring a deleted session indexes its whole log again", async () => {
  assert.equal(forget.restoreSession(BLOG), true);
  await ingestAll();
  assert.equal(forget.deletedSessions().length, 0);
  assert.equal(one<{ title: string }>("SELECT title FROM sessions WHERE id = ?", BLOG).title, "RSS feed for blog");
  assert.equal(count("SELECT COUNT(*) AS n FROM messages WHERE uuid = 'blog-after-delete'"), 1, "read from the start");
});

test("deleting a session found in two folders removes it and its subagent messages everywhere", async () => {
  forget.deleteSession(STRIPE);
  await ingestAll();
  assert.equal(count("SELECT COUNT(*) AS n FROM messages WHERE session_id = ?", STRIPE), 0);
  assert.equal(count("SELECT COUNT(*) AS n FROM files WHERE session_id = ?", STRIPE), 0);
  forget.restoreSession(STRIPE);
  await ingestAll();
  assert.equal(count("SELECT COUNT(*) AS n FROM messages WHERE session_id = ? AND uuid LIKE 'sub-%'", STRIPE), 4);
  assert.equal(
    count("SELECT COUNT(*) AS n FROM messages WHERE session_id = ? AND kind = 'prompt' AND is_sidechain = 0", STRIPE),
    1,
    "still stored once"
  );
});

test("a folder still in Settings cannot be forgotten", () => {
  assert.deepEqual(forget.removedSources(), []);
  assert.throws(() => forget.forgetSource("a"), /Remove the folder/);
});

test("removed folders are listed with what Forget would delete", () => {
  removeSource("a");
  const [r] = forget.removedSources();
  assert.deepEqual(r, { id: "a", label: "Projects", path: path.join(logs, "projects"), sessions: 1, shared: 1 });
  // Removing alone deletes nothing: the index is the backup.
  assert.equal(count("SELECT COUNT(*) AS n FROM sessions"), 2);
});

test("forgetting a removed folder deletes only the sessions read from it alone", async () => {
  const before = hash(blogFile());
  assert.equal(forget.forgetSource("a"), 1);
  assert.equal(count("SELECT COUNT(*) AS n FROM sessions WHERE id = ?", BLOG), 0);
  assert.equal(count("SELECT COUNT(*) AS n FROM projects WHERE name = 'blog'"), 0);
  // The Stripe session is also in the backup folder, which is still scanned.
  assert.equal(count("SELECT COUNT(*) AS n FROM sessions WHERE id = ?", STRIPE), 1);
  assert.equal(count("SELECT COUNT(*) AS n FROM files WHERE source_id = 'a'"), 0);
  assert.deepEqual(forget.removedSources(), []);
  assert.equal(hash(blogFile()), before, "the folder's logs are untouched");
  assert.equal(forget.deletedSessions().length, 0, "forgetting a folder does not block it from being added again");

  await ingestAll();
  assert.equal(count("SELECT COUNT(*) AS n FROM sessions WHERE id = ?", BLOG), 0, "the folder is no longer scanned");
});

test("adding the folder back indexes its sessions again", async () => {
  const c = cfg.readConfig();
  c.sources.push({ id: "a2", label: "Projects", path: path.join(logs, "projects"), enabled: true });
  cfg.writeConfig(c);
  await ingestAll();
  assert.equal(one<{ title: string }>("SELECT title FROM sessions WHERE id = ?", BLOG).title, "RSS feed for blog");
});
