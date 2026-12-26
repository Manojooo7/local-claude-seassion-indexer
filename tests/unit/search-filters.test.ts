// Search filters (tool used, file changed, time, starred, tag) against logs written here.
import { test, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

vi.mock("server-only", () => ({}));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sessiondex-filters-"));
const home = path.join(tmp, "data");
const logs = path.join(tmp, "logs");
process.env.SESSIONDEX_HOME = home; // must be set before the modules below are loaded

const APP = "aaaaaaaa-0000-4000-8000-000000000001"; // Edit src/app.ts, Bash, in "alpha"
const NOTES = "bbbbbbbb-0000-4000-8000-000000000002"; // Write a Windows path, MultiEdit, in "beta"
const NB = "cccccccc-0000-4000-8000-000000000003"; // NotebookEdit, and a Read of src/app.ts
const HUGE = "dddddddd-0000-4000-8000-000000000004"; // a Write whose input is cut at the block limit
const OLD = "eeeeeeee-0000-4000-8000-000000000005"; // no tools, a year ago

const NOW = Date.parse("2026-12-20T12:00:00Z");

function write(project: string, sid: string, ts: string, prompt: string, tools: { name: string; input: object }[]) {
  const cwd = `/work/${project}`;
  const base = { sessionId: sid, timestamp: ts, cwd, isSidechain: false };
  const lines = [
    { ...base, type: "user", uuid: `${sid}-u`, message: { role: "user", content: prompt } },
    {
      ...base,
      type: "assistant",
      uuid: `${sid}-a`,
      message: {
        role: "assistant",
        content: [
          { type: "text", text: `Working on ${prompt}` },
          ...tools.map((t, i) => ({ type: "tool_use", id: `${sid}-t${i}`, name: t.name, input: t.input })),
        ],
      },
    },
  ];
  const dir = path.join(logs, `-work-${project}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${sid}.jsonl`), lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
}

let q: typeof import("../../services/queries");
let marks: typeof import("../../services/marks");
let db: typeof import("../../services/db").db;
const ids = (rows: { id: string }[]) => [...new Set(rows.map((r) => r.id))].sort();

beforeAll(async () => {
  write("alpha", APP, "2026-12-19T10:00:00Z", "fix the login page", [
    { name: "Edit", input: { file_path: "/work/alpha/src/app.ts", old_string: "a", new_string: "b" } },
    { name: "Bash", input: { command: "npm test" } },
  ]);
  write("beta", NOTES, "2026-12-10T10:00:00Z", "fix the release notes", [
    { name: "Write", input: { file_path: "C:\\Users\\me\\notes_v2.md", content: "100% done" } },
    { name: "MultiEdit", input: { file_path: "/work/beta/README.md", edits: [] } },
  ]);
  write("beta", NB, "2026-12-01T10:00:00Z", "plot the login numbers", [
    { name: "NotebookEdit", input: { notebook_path: "/work/beta/analysis.ipynb", new_source: "x" } },
    { name: "Read", input: { file_path: "/work/alpha/src/app.ts" } },
  ]);
  write("beta", HUGE, "2026-11-01T10:00:00Z", "dump the fixtures", [
    { name: "Write", input: { file_path: "/work/beta/fixtures/huge.json", content: "x".repeat(120_000) } },
  ]);
  write("alpha", OLD, "2025-12-01T10:00:00Z", "fix the old login bug", []);

  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(
    path.join(home, "config.json"),
    JSON.stringify({ sources: [{ id: "a", label: "Logs", path: logs, enabled: true }], redactSecrets: true, autoScanSeconds: 0 })
  );
  const { ingestAll } = await import("../../services/ingest");
  q = await import("../../services/queries");
  marks = await import("../../services/marks");
  ({ db } = await import("../../services/db"));
  await ingestAll();
});
afterAll(() => {
  db().close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("lists every tool used, most called first", () => {
  const names = q.toolNames();
  expect(names.map((t) => t.name).sort()).toEqual(["Bash", "Edit", "MultiEdit", "NotebookEdit", "Read", "Write"]);
  expect(names[0]).toEqual({ name: "Write", calls: 2 });
});

test("tool used keeps sessions that called that tool", () => {
  expect(ids(q.filteredSessions({ tool: "Bash" }))).toEqual([APP]);
  expect(ids(q.filteredSessions({ tool: "Write" }))).toEqual([HUGE, NOTES].sort());
  expect(q.filteredSessions({ tool: "Nope" })).toEqual([]);
});

test("file changed matches part of an edited path, case-insensitively", () => {
  expect(ids(q.filteredSessions({ file: "src/app.ts" }))).toEqual([APP]); // NB only read it
  expect(ids(q.filteredSessions({ file: "SRC/App" }))).toEqual([APP]);
  expect(ids(q.filteredSessions({ file: "readme" }))).toEqual([NOTES]); // MultiEdit
  expect(ids(q.filteredSessions({ file: ".ipynb" }))).toEqual([NB]); // NotebookEdit's notebook_path
  expect(ids(q.filteredSessions({ file: "/work/beta" }))).toEqual([HUGE, NB, NOTES].sort());
});

test("file changed treats % _ and backslashes as plain text", () => {
  expect(ids(q.filteredSessions({ file: "me\\notes_v2" }))).toEqual([NOTES]);
  expect(q.filteredSessions({ file: "notes%v2" })).toEqual([]);
  expect(q.filteredSessions({ file: "notes_v3" })).toEqual([]);
  // Only the path is matched, not what was written.
  expect(q.filteredSessions({ file: "100%" })).toEqual([]);
});

test("a tool input cut at the size limit still matches its path", () => {
  expect(ids(q.filteredSessions({ file: "huge.json" }))).toEqual([HUGE]);
});

test("filters combine with search words, the project and each other", () => {
  expect(ids(q.search("fix"))).toEqual([APP, NOTES, OLD].sort());
  expect(ids(q.search("fix", { tool: "Edit" }))).toEqual([APP]);
  expect(ids(q.search("login", { file: "ipynb" }))).toEqual([NB]);
  const beta = q.listProjects().find((p) => p.name === "beta")!.id;
  expect(ids(q.search("fix", { projectId: beta }))).toEqual([NOTES]);
  expect(q.search("fix", { projectId: beta, tool: "Edit" })).toEqual([]);
  expect(ids(q.filteredSessions({ tool: "Write", file: "notes" }))).toEqual([NOTES]);
});

test("since keeps recent matches in a search and recent sessions in a list", () => {
  const week = NOW - 7 * 86_400_000;
  expect(ids(q.search("fix", { since: week }))).toEqual([APP]);
  expect(ids(q.search("login", { since: NOW - 365 * 86_400_000 }))).toEqual([APP, NB].sort());
  expect(ids(q.filteredSessions({ since: week }))).toEqual([APP]);
});

test("starred and tag filters", () => {
  marks.setStarred(NOTES, true);
  marks.addTags(NB, "charts");
  expect(ids(q.search("fix", { starred: true }))).toEqual([NOTES]);
  expect(ids(q.filteredSessions({ tag: "charts" }))).toEqual([NB]);
  expect(q.filteredSessions({ tag: "charts", starred: true })).toEqual([]);
});

test("hasFilter ignores a blank file box", () => {
  expect(q.hasFilter({})).toBe(false);
  expect(q.hasFilter({ file: "  " })).toBe(false);
  expect(q.hasFilter({ tool: "Bash" })).toBe(true);
});

test("the tool index exists, so the filters do not scan every message", () => {
  const plan = db()
    .prepare("EXPLAIN QUERY PLAN SELECT 1 FROM messages WHERE tool_name = 'Edit' AND session_id = ?")
    .all(APP) as { detail: string }[];
  expect(plan.map((p) => p.detail).join(" ")).toMatch(/messages_tool/);
});
