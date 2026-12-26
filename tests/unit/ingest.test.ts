// End-to-end: index a copy of fixtures/ into a temporary data folder.
import { test, beforeAll, afterAll } from "vitest";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sessiondex-test-"));
const home = path.join(tmp, "data");
const logs = path.join(tmp, "logs");
process.env.SESSIONDEX_HOME = home; // must be set before the modules below are loaded

const STRIPE = "11111111-aaaa-4aaa-8aaa-000000000001";
const BLOG = "22222222-bbbb-4bbb-8bbb-000000000002";
const blogFile = () => path.join(logs, "projects", "-Users-demo-code-blog", `${BLOG}.jsonl`);

let ingestAll: typeof import("../../services/ingest").ingestAll;
let db: typeof import("../../services/db").db;
let detectSource: typeof import("../../services/config").detectSource;

beforeAll(async () => {
  fs.cpSync(path.resolve("fixtures"), logs, { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(
    path.join(home, "config.json"),
    JSON.stringify({
      sources: [
        { id: "a", label: "Projects", path: path.join(logs, "projects"), enabled: true },
        { id: "b", label: "Backup", path: path.join(logs, "backup"), enabled: true },
        { id: "c", label: "Gone", path: path.join(tmp, "missing"), enabled: true },
        { id: "d", label: "Paused", path: path.join(tmp, "missing2"), enabled: false },
      ],
      redactSecrets: true,
      autoScanSeconds: 0,
    })
  );
  ({ ingestAll } = await import("../../services/ingest"));
  ({ db } = await import("../../services/db"));
  ({ detectSource } = await import("../../services/config"));
});
afterAll(() => {
  db().close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const q = <T = Record<string, unknown>>(sql: string, ...args: unknown[]) => db().prepare(sql).all(...args) as T[];
const one = <T = Record<string, unknown>>(sql: string, ...args: unknown[]) => db().prepare(sql).get(...args) as T;

test("detectSource recognises the folder layouts", () => {
  assert.equal(detectSource(path.join(logs, "projects")).kind, "projects-root");
  assert.equal(detectSource(path.join(logs, "projects")).dirs.length, 2);
  assert.equal(detectSource(path.join(logs, "backup")).kind, "project-folder");
  assert.equal(detectSource(path.join(tmp, "missing")).kind, "missing");
  assert.equal(detectSource(path.join(logs, "README.md")).kind, "not-a-folder");
  fs.mkdirSync(path.join(tmp, "empty"));
  assert.equal(detectSource(path.join(tmp, "empty")).kind, "empty");
});

test("first scan indexes every session once", async () => {
  const r = await ingestAll();
  assert.equal(r.sources, 3, "paused sources are skipped");
  assert.equal(r.filesRead, 4); // 2 sessions + the backup copy + 1 subagent log
  assert.equal(r.badLines, 2); // the bad line, once per copy
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /Gone: .* is missing/);

  assert.deepEqual(
    q("SELECT name, cwd FROM projects ORDER BY name"),
    [
      { name: "blog", cwd: "/Users/demo/code/blog" },
      { name: "shop-api", cwd: "/Users/demo/code/shop-api" },
    ]
  );
  const s = one<{ title: string; message_count: number; prompt_count: number; git_branch: string }>(
    "SELECT title, message_count, prompt_count, git_branch FROM sessions WHERE id = ?",
    STRIPE
  );
  assert.equal(s.title, "Stripe webhook handler", "ai-title wins; the subagent's title is ignored");
  assert.equal(s.prompt_count, 1);
  assert.equal(s.message_count, 3, "side-chain messages are not counted");
  assert.equal(s.git_branch, "feature/checkout");

  // The backup holds a copy of this session: its prompt must be stored once, not twice.
  const prompt = one<{ n: number }>(
    "SELECT COUNT(*) AS n FROM messages WHERE session_id = ? AND kind = 'prompt' AND is_sidechain = 0",
    STRIPE
  );
  assert.equal(prompt.n, 1);
  assert.equal(one<{ title: string }>("SELECT title FROM sessions WHERE id = ?", BLOG).title, "RSS feed for blog");
});

test("subagent logs land in their session as side-chain messages", () => {
  const rows = q<{ kind: string; is_sidechain: number }>(
    "SELECT kind, is_sidechain FROM messages WHERE session_id = ? AND uuid LIKE 'sub-%'",
    STRIPE
  );
  assert.equal(rows.length, 4);
  assert.ok(rows.every((r) => r.is_sidechain === 1));
});

test("a subagent log updated later does not replace the session title", async () => {
  const sub = path.join(logs, "projects", "-Users-demo-code-shop-api", STRIPE, "subagents", "agent-a7f3.jsonl");
  fs.appendFileSync(sub, JSON.stringify({ type: "ai-title", aiTitle: "Late subagent title", sessionId: STRIPE }) + "\n");
  const r = await ingestAll();
  assert.equal(r.filesRead, 1);
  assert.equal(one<{ title: string }>("SELECT title FROM sessions WHERE id = ?", STRIPE).title, "Stripe webhook handler");
});

test("the last line is read even without a trailing newline", () => {
  const n = one<{ n: number }>("SELECT COUNT(*) AS n FROM messages WHERE session_id = ?", BLOG).n;
  assert.equal(n, 2);
});

test("full-text search finds prompts, replies and subagent text", () => {
  const hits = (term: string) =>
    one<{ n: number }>("SELECT COUNT(*) AS n FROM messages_fts WHERE messages_fts MATCH ?", term).n;
  assert.equal(hits("webhook"), 4);
  assert.equal(hits("idempotency"), 1);
  assert.equal(hits("RSS"), 2);
});

test("a second scan with no changes reads nothing", async () => {
  const r = await ingestAll();
  assert.equal(r.filesRead, 0);
  assert.equal(r.linesRead, 0);
});

test("appended lines are picked up incrementally", async () => {
  const extra = JSON.stringify({
    type: "user",
    uuid: "blog-new-1",
    sessionId: BLOG,
    timestamp: "2026-12-01T15:00:00Z",
    cwd: "/Users/demo/code/blog",
    message: { role: "user", content: "Now add an Atom feed too" },
  });
  // The fixture has no trailing newline, so start the new line with one.
  fs.appendFileSync(blogFile(), "\n" + extra + "\n");
  const r = await ingestAll();
  assert.equal(r.filesRead, 1);
  assert.equal(r.linesRead, 1, "only the new line is read");
  assert.equal(one<{ prompt_count: number }>("SELECT prompt_count FROM sessions WHERE id = ?", BLOG).prompt_count, 2);
});

test("a half-written last line waits for the next scan", async () => {
  const partial = '{"type":"user","uuid":"blog-new-2","sessionId":"' + BLOG + '","message":{"content":"Atom';
  fs.appendFileSync(blogFile(), partial);
  await ingestAll();
  assert.equal(one<{ n: number }>("SELECT COUNT(*) AS n FROM messages WHERE uuid = 'blog-new-2'").n, 0);
  fs.appendFileSync(blogFile(), ' please"},"timestamp":"2026-12-01T15:01:00Z"}\n');
  await ingestAll();
  assert.equal(one<{ text: string }>("SELECT text FROM messages WHERE uuid = 'blog-new-2'").text, "Atom please");
});

test("a file that shrank is read again from the start", async () => {
  const lines = fs.readFileSync(blogFile(), "utf8").split("\n").slice(0, 1);
  fs.writeFileSync(blogFile(), lines.join("\n") + "\n");
  const r = await ingestAll();
  assert.equal(r.filesRead, 1);
  // Nothing is deleted: the index keeps history the logs no longer have.
  assert.equal(one<{ n: number }>("SELECT COUNT(*) AS n FROM messages WHERE session_id = ?", BLOG).n, 4);
});
