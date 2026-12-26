// A single very large session log: the scan must not hold the event loop for the whole file,
// and a scan stopped partway must resume without losing, doubling or miscounting lines.
import { test, beforeAll, afterAll, afterEach, vi } from "vitest";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sessiondex-large-"));
const home = path.join(tmp, "data");
const projects = path.join(tmp, "projects");
const projectDir = path.join(projects, "-Users-demo-code-big");
process.env.SESSIONDEX_HOME = home; // must be set before the modules below are loaded

// Generating and indexing tens of MB takes a few seconds, more on a slow CI runner than
// Vitest's 5 s default allows.
const LARGE_TIMEOUT = 60_000;

const BIG = "33333333-cccc-4ccc-8ccc-000000000003";
const bigFile = path.join(projectDir, `${BIG}.jsonl`);

let ingestAll: typeof import("../../services/ingest").ingestAll;
let db: typeof import("../../services/db").db;
const one = <T = Record<string, unknown>>(sql: string, ...args: unknown[]) => db().prepare(sql).get(...args) as T;

/**
 * Writes `count` message lines (about 1.3 KB each, with multi-byte characters so that some
 * fall across read boundaries), a bad line every 1000 lines, and one repeated line.
 */
function writeLog(file: string, count: number, from = 0) {
  const out: string[] = [];
  const pad = "Ünïcödé — 日本語 🙂 ".repeat(40);
  for (let i = from; i < from + count; i++) {
    out.push(
      JSON.stringify({
        type: i % 2 ? "assistant" : "user",
        uuid: `big-${i}`,
        parentUuid: i ? `big-${i - 1}` : null,
        sessionId: BIG,
        timestamp: new Date(Date.UTC(2026, 11, 1) + i * 1000).toISOString(),
        cwd: "/Users/demo/code/big",
        message: { role: i % 2 ? "assistant" : "user", content: `line ${i} ${pad}` },
      })
    );
    if (i % 1000 === 999) out.push("{not json");
  }
  out.push(out[0]); // the same message twice must be stored once
  fs.appendFileSync(file, out.join("\n") + "\n");
}

beforeAll(async () => {
  fs.mkdirSync(projectDir, { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(
    path.join(home, "config.json"),
    JSON.stringify({
      sources: [{ id: "a", label: "Projects", path: projects, enabled: true }],
      redactSecrets: true,
      autoScanSeconds: 0,
    })
  );
  ({ ingestAll } = await import("../../services/ingest"));
  ({ db } = await import("../../services/db"));
});
afterEach(() => vi.restoreAllMocks());
afterAll(() => {
  db().close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const messages = () => one<{ n: number }>("SELECT COUNT(DISTINCT uuid) AS n FROM messages WHERE session_id = ?", BIG).n;
const fileRow = () =>
  one<{ size: number; mtime_ms: number; byte_offset: number; bad_lines: number }>(
    "SELECT size, mtime_ms, byte_offset, bad_lines FROM files WHERE path = ?",
    bigFile
  );

test("other work keeps running while one large log is indexed", async () => {
  writeLog(bigFile, 20_000); // about 27 MB in one file
  const size = fs.statSync(bigFile).size;
  assert.ok(size > 20 * 1024 * 1024, `log is ${size} bytes`);

  // A stand-in for the server answering requests: a timer that should fire every few ms.
  let ticks = 0;
  let worstGap = 0;
  let last = performance.now();
  let running = true;
  const tick = () => {
    const now = performance.now();
    worstGap = Math.max(worstGap, now - last);
    last = now;
    ticks++;
    if (running) setTimeout(tick, 1);
  };
  setTimeout(tick, 1);

  const started = performance.now();
  const r = await ingestAll();
  const took = performance.now() - started;
  running = false;

  assert.deepEqual(r.errors, []);
  assert.equal(r.filesRead, 1);
  assert.equal(r.linesRead, 20_000 + 20 + 1);
  assert.equal(r.badLines, 20);
  assert.equal(messages(), 20_000);

  // The scan takes far longer than any single pause it causes.
  assert.ok(ticks >= 10, `timer ran ${ticks} times during a ${Math.round(took)} ms scan`);
  assert.ok(worstGap < Math.max(250, took / 4), `longest pause was ${Math.round(worstGap)} ms of ${Math.round(took)} ms`);

  const row = fileRow();
  assert.equal(row.byte_offset, size);
  assert.equal(row.bad_lines, 20);
  assert.notEqual(row.mtime_ms, -1, "a finished file is not marked in progress");

  // Multi-byte characters that fell across a read boundary are stored intact.
  const text = one<{ text: string }>("SELECT text FROM messages WHERE uuid = 'big-777'").text;
  assert.ok(text.startsWith("line 777 Ünïcödé — 日本語 🙂"), text.slice(0, 40));
  assert.ok(!text.includes("\uFFFD"));
  const broken = one<{ n: number }>("SELECT COUNT(*) AS n FROM messages WHERE text LIKE '%' || char(65533) || '%'").n;
  assert.equal(broken, 0);
}, LARGE_TIMEOUT);

test("a scan stopped partway resumes where it stopped", async () => {
  const before = fs.statSync(bigFile).size;
  writeLog(bigFile, 10_000, 20_000); // about 13 MB appended: several read batches
  const size = fs.statSync(bigFile).size;

  // Fail the third read of this scan, as if the app had quit there.
  const realRead = fs.readSync;
  let reads = 0;
  vi.spyOn(fs, "readSync").mockImplementation(((...args: Parameters<typeof fs.readSync>) => {
    if (++reads === 3) throw new Error("simulated stop");
    return realRead(...args);
  }) as typeof fs.readSync);

  const first = await ingestAll();
  assert.equal(first.errors.length, 1);
  assert.match(first.errors[0], /simulated stop/);
  vi.restoreAllMocks();

  const partial = fileRow();
  assert.equal(partial.mtime_ms, -1, "an unfinished file is marked in progress");
  assert.ok(partial.byte_offset > before && partial.byte_offset < size, `stopped at ${partial.byte_offset}`);
  assert.equal(partial.bad_lines, 20 + first.badLines, "bad lines saved with the progress match what was read");
  assert.equal(messages(), 20_000 + first.linesRead - first.badLines, "the lines read so far are stored");

  const second = await ingestAll();
  assert.deepEqual(second.errors, []);
  assert.equal(second.filesRead, 1);
  assert.equal(
    first.linesRead + second.linesRead,
    10_000 + 10 + 1,
    "every appended line is read exactly once across the two scans"
  );
  assert.equal(messages(), 30_000);

  const row = fileRow();
  assert.equal(row.byte_offset, size);
  assert.equal(row.bad_lines, 30);
  assert.notEqual(row.mtime_ms, -1);

  const third = await ingestAll();
  assert.equal(third.filesRead, 0, "a finished file is not read again");
}, LARGE_TIMEOUT);
