// Usage stats: token usage from assistant lines, sessions per day, most-used tools.
import { test, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseLine } from "../../lib/parser";
import { bucketFor, bucketKey, compactNumber, periods, rangeStart, parseRange } from "../../lib/stats-range";
import { niceCeil } from "../../components/stats/stats-charts";

vi.mock("server-only", () => ({}));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sessiondex-stats-"));
const home = path.join(tmp, "data");
const logs = path.join(tmp, "logs");
process.env.SESSIONDEX_HOME = home; // must be set before the modules below are loaded

const A = "aaaaaaaa-0000-4000-8000-00000000000a"; // alpha, Dec 20: split response, subagent
const B = "bbbbbbbb-0000-4000-8000-00000000000b"; // beta, Dec 24: another model
const NOW = Date.parse("2026-12-26T12:00:00Z");

const usage = (input: number, output: number, cacheWrite = 0, cacheRead = 0) => ({
  input_tokens: input,
  output_tokens: output,
  cache_creation_input_tokens: cacheWrite,
  cache_read_input_tokens: cacheRead,
});
type L = Record<string, unknown>;
const user = (sid: string, cwd: string, uuid: string, ts: string, text: string): L => ({
  type: "user", uuid, sessionId: sid, timestamp: ts, cwd, message: { role: "user", content: text },
});
const asst = (sid: string, cwd: string, uuid: string, ts: string, content: unknown[], msg: L = {}): L => ({
  type: "assistant", uuid, sessionId: sid, timestamp: ts, cwd, message: { role: "assistant", content, ...msg },
});
const tool = (id: string, name: string) => ({ type: "tool_use", id, name, input: { command: "ls" } });

function put(file: string, lines: L[]) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
}

let db: typeof import("../../services/db").db;
let ingestAll: typeof import("../../services/ingest").ingestAll;
let usageStats: typeof import("../../services/stats").usageStats;
let deleteSession: typeof import("../../services/forget").deleteSession;

beforeAll(async () => {
  const a = "/work/alpha";
  const t = "2026-12-20T12:00:00Z";
  const m1 = { id: "msg_1", model: "claude-opus-5-5" };
  put(path.join(logs, "-work-alpha", `${A}.jsonl`), [
    user(A, a, "a-u1", t, "first prompt"),
    // One response written as three lines (text, then two tool calls). The first was logged
    // while streaming, with a lower output count; the response counts once, with the final numbers.
    asst(A, a, "a-1", t, [{ type: "text", text: "Looking." }], { ...m1, usage: usage(10, 1, 100, 1000) }),
    asst(A, a, "a-2", t, [tool("t1", "Bash")], { ...m1, usage: usage(10, 50, 100, 1000) }),
    asst(A, a, "a-3", t, [tool("t2", "Bash")], { ...m1, usage: usage(10, 50, 100, 1000) }),
    user(A, a, "a-u2", t, "second prompt"),
    // A response with nothing to show still used tokens.
    asst(A, a, "a-4", t, [], { id: "msg_2", model: "claude-opus-5-5", usage: usage(5, 5) }),
    // Synthetic lines carry zero usage and are left out.
    asst(A, a, "a-5", t, [{ type: "text", text: "No response requested." }], { id: "msg_s", model: "<synthetic>", usage: usage(0, 0) }),
  ]);
  put(path.join(logs, "-work-alpha", A, "subagents", "agent-1.jsonl"), [
    { ...asst(A, a, "s-1", t, [tool("t3", "Read")], { id: "msg_sub", model: "claude-haiku-5-5", usage: usage(20, 2) }), isSidechain: true },
  ]);
  const b = "/work/beta";
  const tb = "2026-12-24T12:00:00Z";
  put(path.join(logs, "-work-beta", `${B}.jsonl`), [
    user(B, b, "b-u1", tb, "beta prompt"),
    asst(B, b, "b-1", tb, [tool("t4", "Read")], { id: "msg_b", model: "claude-sonnet-5-6", usage: usage(1, 2, 3, 4) }),
  ]);
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(
    path.join(home, "config.json"),
    JSON.stringify({ sources: [{ id: "s", label: "Logs", path: logs, enabled: true }], redactSecrets: true, autoScanSeconds: 0 })
  );
  ({ db } = await import("../../services/db"));
  ({ ingestAll } = await import("../../services/ingest"));
  ({ usageStats } = await import("../../services/stats"));
  ({ deleteSession } = await import("../../services/forget"));
  await ingestAll();
});
afterAll(() => {
  db().close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("parser reads usage, and keeps it on lines with nothing to show", () => {
  const line = JSON.stringify(
    asst(A, "/w", "u1", "2026-12-20T12:00:00Z", [{ type: "text", text: "hi" }], { id: "msg_x", model: "m", usage: usage(1, 2, 3, 4) })
  );
  const p = parseLine(line);
  expect(p?.type === "message" && p.usage).toEqual({ messageId: "msg_x", model: "m", input: 1, output: 2, cacheWrite: 3, cacheRead: 4 });
  const empty = parseLine(JSON.stringify(asst(A, "/w", "u2", "2026-12-20T12:00:00Z", [], { usage: usage(7, 0) })));
  expect(empty).toMatchObject({ type: "usage", usage: { messageId: "u2", input: 7 } });
  const zero = parseLine(JSON.stringify(asst(A, "/w", "u3", "2026-12-20T12:00:00Z", [], { usage: usage(0, 0) })));
  expect(zero).toEqual({ type: "skip" });
  // Users' lines never count, even if they carried a usage field.
  const u = parseLine(JSON.stringify({ ...user(A, "/w", "u4", "2026-12-20T12:00:00Z", "x"), message: { role: "user", content: "x", usage: usage(9, 9) } }));
  expect(u?.type === "message" && u.usage).toBe(undefined);
});

test("each response counts once, with its largest numbers, subagents included", () => {
  const s = usageStats({ days: 30, now: NOW });
  expect(s.bucket).toBe("day");
  expect(s.models).toEqual([
    { model: "claude-opus-5-5", responses: 2, input: 15, output: 55, cacheWrite: 100, cacheRead: 1000, total: 1170 },
    { model: "claude-haiku-5-5", responses: 1, input: 20, output: 2, cacheWrite: 0, cacheRead: 0, total: 22 },
    { model: "claude-sonnet-5-6", responses: 1, input: 1, output: 2, cacheWrite: 3, cacheRead: 4, total: 10 },
  ]);
  expect(s.totals).toEqual({
    sessions: 2,
    prompts: 3,
    toolCalls: 4,
    tokens: { input: 36, output: 59, cacheWrite: 103, cacheRead: 1004, total: 1202 },
  });
  expect(s.sessionsWithUsage).toBe(2);
});

test("sessions and tokens per day, with empty days filled in", () => {
  const s = usageStats({ days: 7, now: NOW });
  expect(s.periods).toHaveLength(7);
  expect(s.periods.map((p) => p.sessions)).toEqual([1, 0, 0, 0, 1, 0, 0]);
  expect(s.periods[0].key).toBe(bucketKey(Date.parse("2026-12-20T12:00:00Z"), "day"));
  expect(s.periods[0].tokens.total).toBe(1192);
  expect(s.periods[4].tokens).toEqual({ input: 1, output: 2, cacheWrite: 3, cacheRead: 4, total: 10 });
  // A range that starts after both sessions has none.
  expect(usageStats({ days: 1, now: NOW }).totals.sessions).toBe(0);
});

test("most-used tools, and the project filter", () => {
  expect(usageStats({ days: 30, now: NOW }).tools).toEqual([
    { name: "Bash", calls: 2, sessions: 1 },
    { name: "Read", calls: 2, sessions: 2 },
  ]);
  const beta = db().prepare("SELECT id FROM projects WHERE name = 'beta'").get() as { id: string };
  const s = usageStats({ days: 30, projectId: beta.id, now: NOW });
  expect(s.totals.sessions).toBe(1);
  expect(s.tools).toEqual([{ name: "Read", calls: 1, sessions: 1 }]);
  expect(s.models.map((m) => m.model)).toEqual(["claude-sonnet-5-6"]);
});

test("all time starts at the first session", () => {
  const s = usageStats({ days: 0, now: NOW });
  expect(s.start).toBe(Date.parse("2026-12-20T12:00:00Z"));
  expect(s.periods).toHaveLength(7);
  expect(s.totals.sessions).toBe(2);
});

test("an index built before usage was kept reads every log again, without duplicating anything", async () => {
  const count = (t: string) => (db().prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n;
  const messages = count("messages");
  db().exec("DELETE FROM usage; UPDATE meta SET value = '0' WHERE key = 'indexVersion'");
  expect(count("usage")).toBe(0);
  await ingestAll();
  expect(count("usage")).toBe(4);
  expect(count("messages")).toBe(messages);
  expect(usageStats({ days: 30, now: NOW }).totals.tokens.total).toBe(1202);
  // Unchanged logs are not read again on the next scan.
  expect((await ingestAll()).filesRead).toBe(0);
});

test("deleting a session removes its usage", () => {
  deleteSession(B);
  const s = usageStats({ days: 30, now: NOW });
  expect(s.totals.sessions).toBe(1);
  expect(s.models.map((m) => m.model)).not.toContain("claude-sonnet-5-6");
  expect((db().prepare("SELECT COUNT(*) AS n FROM usage WHERE session_id = ?").get(B) as { n: number }).n).toBe(0);
});

test("ranges, buckets and number formats", () => {
  expect(parseRange("90d").days).toBe(90);
  expect(parseRange("nonsense").value).toBe("30d");
  const start = rangeStart(7, NOW);
  expect(new Date(start).getHours()).toBe(0);
  expect(periods(start, "day", NOW)).toHaveLength(7);
  expect(bucketFor(rangeStart(90, NOW), NOW)).toBe("day");
  expect(bucketFor(rangeStart(365, NOW), NOW)).toBe("month");
  expect(periods(rangeStart(365, NOW), "month", NOW)).toHaveLength(13);
  expect([niceCeil(0), niceCeil(3), niceCeil(7), niceCeil(18), niceCeil(1202), niceCeil(2100)]).toEqual([1, 5, 10, 20, 2000, 2500]);
  expect([compactNumber(950), compactNumber(12_345), compactNumber(4_500_000)]).toEqual(["950", "12.3K", "4.5M"]);
});
