// The files view: files sessions touched, and the sessions that touched one file.
import { test, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { toolFilePath, splitPath, fileHref } from "../../lib/file-path";

vi.mock("server-only", () => ({}));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sessiondex-files-"));
const home = path.join(tmp, "data");
const logs = path.join(tmp, "logs");
process.env.SESSIONDEX_HOME = home; // must be set before the modules below are loaded

const EDIT = "aaaaaaaa-0000-4000-8000-000000000001"; // reads then edits src/app.ts twice
const READ = "bbbbbbbb-0000-4000-8000-000000000002"; // only reads src/app.ts, writes a Windows path
const NB = "cccccccc-0000-4000-8000-000000000003"; // a notebook, in project "beta"
const HUGE = "dddddddd-0000-4000-8000-000000000004"; // a Write cut at the block limit
const APP = "/work/alpha/src/app.ts";
const WIN = "C:\\Users\\me\\notes_v2.md";

function write(project: string, sid: string, ts: string, tools: { name: string; input: object }[]) {
  const cwd = `/work/${project}`;
  const base = { sessionId: sid, timestamp: ts, cwd, isSidechain: false };
  const lines = [
    { ...base, type: "user", uuid: `${sid}-u`, message: { role: "user", content: `work in ${project}` } },
    {
      ...base,
      type: "assistant",
      uuid: `${sid}-a`,
      message: {
        role: "assistant",
        content: tools.map((t, i) => ({ type: "tool_use", id: `${sid}-t${i}`, name: t.name, input: t.input })),
      },
    },
  ];
  const dir = path.join(logs, `-work-${project}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${sid}.jsonl`), lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
}

let files: typeof import("../../services/files");
let q: typeof import("../../services/queries");
let db: typeof import("../../services/db").db;

beforeAll(async () => {
  write("alpha", EDIT, "2026-12-19T10:00:00Z", [
    { name: "Read", input: { file_path: APP } },
    { name: "Edit", input: { file_path: APP, old_string: "a", new_string: "b" } },
    { name: "Edit", input: { file_path: APP, old_string: "b", new_string: "c" } },
    { name: "Bash", input: { command: "cat /work/alpha/other.ts" } },
  ]);
  write("alpha", READ, "2026-12-10T10:00:00Z", [
    { name: "Read", input: { file_path: APP } },
    { name: "Write", input: { file_path: WIN, content: "100% done" } },
  ]);
  write("beta", NB, "2026-12-01T10:00:00Z", [
    { name: "NotebookEdit", input: { notebook_path: "/work/beta/analysis.ipynb", new_source: "x" } },
  ]);
  write("beta", HUGE, "2026-11-01T10:00:00Z", [
    { name: "Write", input: { file_path: "/work/beta/fixtures/huge.json", content: "x".repeat(120_000) } },
  ]);

  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(
    path.join(home, "config.json"),
    JSON.stringify({ sources: [{ id: "a", label: "Logs", path: logs, enabled: true }], redactSecrets: true, autoScanSeconds: 0 })
  );
  const { ingestAll } = await import("../../services/ingest");
  files = await import("../../services/files");
  q = await import("../../services/queries");
  ({ db } = await import("../../services/db"));
  await ingestAll();
});
afterAll(() => {
  db().close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("lists every touched file, most recently touched first, with session counts", () => {
  const { files: rows, total } = files.touchedFiles();
  expect(total).toBe(4);
  expect(rows.map((f) => f.path)).toEqual([APP, WIN, "/work/beta/analysis.ipynb", "/work/beta/fixtures/huge.json"]);
  expect(rows[0]).toMatchObject({ sessions: 2, changed: 1, last_at: Date.parse("2026-12-19T10:00:00Z") });
  expect(rows[1]).toMatchObject({ sessions: 1, changed: 1 });
});

test("a tool input cut at the size limit still gives its path", () => {
  const huge = db()
    .prepare("SELECT json_valid(text) AS ok FROM messages WHERE session_id = ? AND kind = 'tool_use'")
    .get(HUGE) as { ok: number };
  expect(huge.ok).toBe(0);
  expect(files.fileSessions("/work/beta/fixtures/huge.json").map((s) => s.id)).toEqual([HUGE]);
});

test("filters the list by part of the path and by project", () => {
  expect(files.touchedFiles({ text: "SRC/App" }).files.map((f) => f.path)).toEqual([APP]);
  expect(files.touchedFiles({ text: "me\\notes_v2" }).files.map((f) => f.path)).toEqual([WIN]);
  expect(files.touchedFiles({ text: "notes%v2" }).total).toBe(0);
  const beta = q.listProjects().find((p) => p.name === "beta")!.id;
  expect(files.touchedFiles({ projectId: beta }).files.map((f) => f.path).sort()).toEqual([
    "/work/beta/analysis.ipynb",
    "/work/beta/fixtures/huge.json",
  ]);
});

test("the limit cuts the list but not the total", () => {
  const { files: rows, total } = files.touchedFiles({ limit: 2 });
  expect(rows).toHaveLength(2);
  expect(total).toBe(4);
});

test("lists every session that touched one file, with reads and edits", () => {
  const rows = files.fileSessions(APP);
  expect(rows.map((s) => s.id)).toEqual([EDIT, READ]);
  expect(rows[0]).toMatchObject({ reads: 1, edits: 2, title: expect.any(String), starred: false });
  expect(rows[1]).toMatchObject({ reads: 1, edits: 0 });
  // Exact path only: part of a path matches nothing here.
  expect(files.fileSessions("src/app.ts")).toEqual([]);
  // A path only named inside a Bash command is not a file touch.
  expect(files.fileSessions("/work/alpha/other.ts")).toEqual([]);
});

test("lists the files one session touched, changed ones first", () => {
  expect(files.sessionFiles(READ)).toEqual([
    { path: WIN, reads: 0, edits: 1 },
    { path: APP, reads: 1, edits: 0 },
  ]);
  expect(files.sessionFiles("nope")).toEqual([]);
});

test("toolFilePath reads file_path or notebook_path, even from clipped JSON", () => {
  expect(toolFilePath('{\n  "file_path": "C:\\\\a\\\\b.ts",\n  "content": "xx')).toBe("C:\\a\\b.ts");
  expect(toolFilePath('{ "notebook_path": "/n.ipynb" }')).toBe("/n.ipynb");
  expect(toolFilePath('{ "command": "ls" }')).toBeUndefined();
});

test("splitPath and fileHref", () => {
  expect(splitPath("/a/b/c.ts")).toEqual({ dir: "/a/b/", name: "c.ts" });
  expect(splitPath("C:\\x\\y.md")).toEqual({ dir: "C:\\x\\", name: "y.md" });
  expect(splitPath("plain")).toEqual({ dir: "", name: "plain" });
  expect(fileHref("/a b/c#d.ts")).toBe("/files?path=%2Fa%20b%2Fc%23d.ts");
});

test("a deleted session drops out of the files view and comes back on restore", async () => {
  const forget = await import("../../services/forget");
  expect(forget.deleteSession(EDIT)).toBe(true);
  expect(files.fileSessions(APP).map((s) => s.id)).toEqual([READ]);
  expect(files.touchedFiles({ text: "app.ts" }).files[0]).toMatchObject({ sessions: 1, changed: 0 });
  expect(forget.restoreSession(EDIT)).toBe(true);
  await (await import("../../services/ingest")).ingestAll();
  expect(files.fileSessions(APP).map((s) => s.id)).toEqual([EDIT, READ]);
});
