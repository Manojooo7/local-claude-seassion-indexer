// Codex CLI sessions: reading rollout lines, finding Codex folders, indexing, and continuing.
import { test, expect, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { codexSessionId, isCodexLog, parseCodexLine } from "../../lib/codex-parser";
import { patchFiles, resolveIn } from "../../lib/file-path";
import { toolLabel } from "../../lib/parser";
import { buildHandoff } from "../../lib/handoff";
import { resumeArgs, resumeCommand } from "../../lib/resume";
import { findCodexResumeTarget } from "../../services/resume-target";
import { posixScript, cmdScript } from "../../services/terminal";

vi.mock("server-only", () => ({}));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sessiondex-codex-"));
const home = path.join(tmp, "data");
const logs = path.join(tmp, "logs");
process.env.SESSIONDEX_HOME = home; // must be set before the modules below are loaded

const ID = "88888888-cdcd-4cdc-8cdc-000000000008";
const CWD = "/Users/demo/code/notes";
const SID = "99999999-0000-4000-8000-000000000009";
const line = (type: string, payload: object, timestamp = "2026-12-18T09:00:00.000Z") =>
  JSON.stringify({ timestamp, type, payload });

let db: typeof import("../../services/db").db;
let ingestAll: typeof import("../../services/ingest").ingestAll;
let detectSource: typeof import("../../services/config").detectSource;
let files: typeof import("../../services/files");
let q: typeof import("../../services/queries");

beforeAll(async () => {
  fs.cpSync(path.resolve("fixtures"), logs, { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(
    path.join(home, "config.json"),
    JSON.stringify({
      sources: [
        { id: "claude", label: "Projects", path: path.join(logs, "projects"), enabled: true },
        // Codex's home folder, not its sessions folder: the logs are four levels down.
        { id: "codex", label: "Codex", path: path.join(logs, "codex"), enabled: true },
      ],
      redactSecrets: true,
      autoScanSeconds: 0,
    })
  );
  ({ db } = await import("../../services/db"));
  ({ ingestAll } = await import("../../services/ingest"));
  ({ detectSource } = await import("../../services/config"));
  files = await import("../../services/files");
  q = await import("../../services/queries");
  await ingestAll();
});
afterAll(() => {
  db().close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const one = <T = Record<string, unknown>>(sql: string, ...args: unknown[]) => db().prepare(sql).get(...args) as T;
const all = <T = Record<string, unknown>>(sql: string, ...args: unknown[]) => db().prepare(sql).all(...args) as T[];

// ── Parsing ──────────────────────────────────────────────────────────────────

test("a rollout file name gives the session ID", () => {
  expect(codexSessionId(`rollout-2026-12-18T09-00-00-${ID}.jsonl`)).toBe(ID);
  expect(isCodexLog(`rollout-2026-12-18T09-00-00-${ID}.jsonl`)).toBe(true);
  expect(isCodexLog(`${ID}.jsonl`)).toBe(false); // a Claude Code log
  expect(isCodexLog("rollout-notes.jsonl")).toBe(false);
});

test("session_meta and turn_context tell where the session ran and which model", () => {
  expect(parseCodexLine(line("session_meta", { id: SID, cwd: CWD, git: { branch: "main" } }), SID)).toMatchObject({
    type: "context",
    cwd: CWD,
    gitBranch: "main",
  });
  expect(parseCodexLine(line("turn_context", { cwd: CWD, model: "gpt-5.5-codex" }), SID)).toMatchObject({
    type: "context",
    model: "gpt-5.5-codex",
  });
});

test("the person's prompt is a prompt; injected context and developer text are meta", () => {
  const msg = (role: string, text: string) =>
    parseCodexLine(line("response_item", { type: "message", role, content: [{ type: "input_text", text }] }), SID);
  expect(msg("user", "Fix the build")).toMatchObject({ type: "message", role: "user", blocks: [{ kind: "prompt" }] });
  expect(msg("user", "<environment_context>\n<cwd>/x</cwd>\n</environment_context>")).toMatchObject({ blocks: [{ kind: "meta" }] });
  expect(msg("user", "# AGENTS.md instructions for /x\n\nBe brief.")).toMatchObject({ blocks: [{ kind: "meta" }] });
  expect(msg("user", "<b>bold</b> is not a wrapper tag around everything, so this stays a prompt")).toMatchObject({
    blocks: [{ kind: "prompt" }],
  });
  expect(msg("developer", "Sandbox rules")).toMatchObject({ role: "system", blocks: [{ kind: "meta" }] });
  expect(msg("assistant", "Done.")).toMatchObject({ role: "assistant", blocks: [{ kind: "text", text: "Done." }] });
});

test("the same line always gets the same ID, so a rescan stores it once", () => {
  const l = line("response_item", { type: "message", role: "user", content: [{ type: "input_text", text: "hi" }] });
  const a = parseCodexLine(l, SID);
  const b = parseCodexLine(l, SID);
  expect(a && "uuid" in a && b && "uuid" in b && a.uuid === b.uuid).toBe(true);
});

test("tool calls keep their call ID; shell exit codes mark errors", () => {
  const call = parseCodexLine(
    line("response_item", { type: "function_call", name: "shell", arguments: '{"command":["bash","-lc","npm test"]}', call_id: "c1" }),
    SID
  );
  expect(call).toMatchObject({ blocks: [{ kind: "tool_use", toolName: "shell", toolUseId: "c1" }] });
  const out = parseCodexLine(
    line("response_item", { type: "function_call_output", call_id: "c1", output: '{"output":"FAIL","metadata":{"exit_code":1}}' }),
    SID
  );
  expect(out).toMatchObject({ role: "user", blocks: [{ kind: "tool_result", toolUseId: "c1", isError: true, text: "FAIL" }] });
  const ok = parseCodexLine(line("response_item", { type: "function_call_output", call_id: "c2", output: { content: "fine", success: true } }), SID);
  expect(ok).toMatchObject({ blocks: [{ isError: false, text: "fine" }] });
});

test("apply_patch is recognised in all its shapes", () => {
  const patch = "*** Begin Patch\n*** Update File: a.ts\n*** End Patch";
  const shapes = [
    { type: "custom_tool_call", name: "apply_patch", call_id: "p", input: patch },
    { type: "function_call", name: "apply_patch", call_id: "p", arguments: JSON.stringify({ input: patch }) },
    { type: "function_call", name: "shell", call_id: "p", arguments: JSON.stringify({ command: ["apply_patch", patch] }) },
  ];
  for (const s of shapes) {
    expect(parseCodexLine(line("response_item", s), SID)).toMatchObject({ blocks: [{ toolName: "apply_patch", text: patch }] });
  }
});

test("reasoning shows its summary as thinking; encrypted reasoning alone is skipped", () => {
  const r = parseCodexLine(
    line("response_item", { type: "reasoning", summary: [{ type: "summary_text", text: "Plan it" }], encrypted_content: "x" }),
    SID
  );
  expect(r).toMatchObject({ blocks: [{ kind: "thinking", text: "Plan it" }] });
  expect(parseCodexLine(line("response_item", { type: "reasoning", summary: [], encrypted_content: "x" }), SID)).toEqual({ type: "skip" });
});

test("token counts become usage, cached input kept apart, keyed by the running total", () => {
  const u = (input: number, cached: number, output: number, total: number) => ({
    input_tokens: input,
    cached_input_tokens: cached,
    output_tokens: output,
    total_tokens: total,
  });
  const p = parseCodexLine(
    line("event_msg", { type: "token_count", info: { total_token_usage: u(9000, 5000, 600, 9600), last_token_usage: u(3500, 2000, 100, 3600) } }),
    SID
  );
  expect(p).toMatchObject({ type: "usage", usage: { messageId: "total-9600", input: 1500, cacheRead: 2000, output: 100 } });
  expect(parseCodexLine(line("event_msg", { type: "token_count", info: null }), SID)).toEqual({ type: "skip" });
  // The event copies of messages are skipped: the response items already carry them.
  expect(parseCodexLine(line("event_msg", { type: "user_message", message: "hi" }), SID)).toEqual({ type: "skip" });
});

test("logs from before mid-2025, with no {type, payload} wrapper, are read too", () => {
  expect(parseCodexLine(JSON.stringify({ id: SID, timestamp: "2025-05-01T10:00:00Z", instructions: null }), SID)).toEqual({
    type: "skip", // no cwd in the old first line
  });
  expect(parseCodexLine(JSON.stringify({ type: "message", role: "user", content: [{ type: "input_text", text: "Old prompt" }] }), SID)).toMatchObject({
    type: "message",
    blocks: [{ kind: "prompt", text: "Old prompt" }],
  });
  expect(parseCodexLine(JSON.stringify({ record_type: "state" }), SID)).toEqual({ type: "skip" });
  expect(parseCodexLine("{not json", SID)).toBeNull();
});

test("patch headers name the files; relative paths resolve in the session's folder", () => {
  const patch = "*** Begin Patch\n*** Update File: src/a.ts\n*** Move to: src/b.ts\n*** Add File: /abs/c.ts\n*** Delete File: d.ts\n*** Update File: src/a.ts\n*** End Patch";
  expect(patchFiles(patch)).toEqual(["src/a.ts", "src/b.ts", "/abs/c.ts", "d.ts"]);
  expect(resolveIn("/repo/", "./src/a.ts")).toBe("/repo/src/a.ts");
  expect(resolveIn("/repo", "/abs/c.ts")).toBe("/abs/c.ts");
  expect(resolveIn("C:\\repo", "src\\a.ts")).toBe("C:\\repo\\src\\a.ts");
  expect(resolveIn("?/guessed", "a.ts")).toBe("/guessed/a.ts");
  expect(toolLabel("apply_patch", patch)).toBe("apply_patch · src/a.ts, src/b.ts, /abs/c.ts +1 more");
  expect(toolLabel("shell", '{"command":["bash","-lc","npm test"]}')).toBe("shell · npm test");
  expect(toolLabel("exec_command", '{"cmd":"ls -la"}')).toBe("exec_command · ls -la");
});

// ── Folders and indexing ─────────────────────────────────────────────────────

test("detectSource finds Codex logs in ~/.codex, ~/.codex/sessions or one day's folder", () => {
  for (const p of ["codex", "codex/sessions", "codex/sessions/2026/12/18"]) {
    expect(detectSource(path.join(logs, p))).toMatchObject({ kind: "codex-sessions", agent: "codex", sessionFiles: 1 });
  }
  expect(detectSource(path.join(logs, "projects"))).toMatchObject({ kind: "projects-root", agent: "claude" });
});

test("a Codex session is indexed with its folder, branch, title and tool", () => {
  const s = one<{ agent: string; cwd: string; git_branch: string; title: string; prompt_count: number; message_count: number }>(
    `SELECT s.agent, p.cwd, s.git_branch, s.title, s.prompt_count, s.message_count
     FROM sessions s JOIN projects p ON p.id = s.project_id WHERE s.id = ?`,
    ID
  );
  expect(s).toEqual({
    agent: "codex",
    cwd: CWD,
    git_branch: "main",
    title: "Add a word count to the notes CLI",
    prompt_count: 1,
    message_count: 2,
  });
  // Claude Code sessions are still marked as such.
  expect(one<{ n: number }>("SELECT COUNT(*) AS n FROM sessions WHERE agent = 'claude'").n).toBeGreaterThan(0);
});

test("its blocks are stored once each, in order, with tool results paired to calls", () => {
  const rows = all<{ kind: string; tool_name: string | null; tool_use_id: string | null; is_error: number }>(
    "SELECT kind, tool_name, tool_use_id, is_error FROM messages WHERE session_id = ? ORDER BY ts, rowid",
    ID
  );
  expect(rows.map((r) => r.kind)).toEqual([
    "meta", // developer permissions
    "meta", // AGENTS.md
    "meta", // environment context
    "prompt",
    "thinking",
    "tool_use",
    "tool_result",
    "tool_use",
    "tool_result",
    "tool_use",
    "tool_result",
    "text",
  ]);
  expect(rows.filter((r) => r.kind === "tool_use").map((r) => r.tool_name)).toEqual(["shell", "apply_patch", "shell"]);
  expect(rows.filter((r) => r.is_error).map((r) => r.tool_use_id)).toEqual(["call_test"]);
});

test("a rescan of an unchanged log adds nothing", async () => {
  const before = one<{ n: number }>("SELECT COUNT(*) AS n FROM messages").n;
  db().prepare("UPDATE files SET byte_offset = 0, mtime_ms = -1").run(); // force a full reread
  await ingestAll();
  expect(one<{ n: number }>("SELECT COUNT(*) AS n FROM messages").n).toBe(before);
});

test("token counts are stored per response, the repeated one once, with the turn's model", () => {
  const rows = all("SELECT model, input_tokens, output_tokens, cache_read_tokens FROM usage WHERE session_id = ? ORDER BY ts", ID);
  expect(rows).toEqual([
    { model: "gpt-5.5-codex", input_tokens: 2000, output_tokens: 400, cache_read_tokens: 3000 },
    { model: "gpt-5.5-codex", input_tokens: 1500, output_tokens: 100, cache_read_tokens: 2000 },
  ]);
});

test("the files view and the file filter include files Codex patched", () => {
  expect(files.sessionFiles(ID)).toEqual([
    { path: `${CWD}/src/cli.ts`, reads: 0, edits: 1 },
    { path: `${CWD}/src/count.ts`, reads: 0, edits: 1 },
  ]);
  expect(files.fileSessions(`${CWD}/src/count.ts`).map((s) => s.id)).toEqual([ID]);
  expect(files.touchedFiles({ text: "count.ts" }).files.map((f) => f.path)).toEqual([`${CWD}/src/count.ts`]);
  expect(q.filteredSessions({ file: `${CWD}/src/cli.ts` }).map((s) => s.id)).toEqual([ID]);
  expect(q.filteredSessions({ file: "count.ts" }).map((s) => s.id)).toEqual([ID]);
});

test("sessions can be filtered by the tool that wrote them", () => {
  expect(q.filteredSessions({ agent: "codex" }).map((s) => s.id)).toEqual([ID]);
  expect(q.filteredSessions({ agent: "claude" }).map((s) => s.id)).not.toContain(ID);
  expect(q.agentCounts()).toEqual(expect.arrayContaining([{ agent: "codex", sessions: 1 }]));
  expect(q.search("wordCount", { agent: "codex" }).map((h) => h.id)).toContain(ID);
  expect(q.search("wordCount", { agent: "claude" })).toEqual([]);
});

// ── Continuing ───────────────────────────────────────────────────────────────

test("codex resume and codex fork take the session ID, and only for logs in Codex's folder", () => {
  const sessionsDir = path.join(logs, "codex", "sessions");
  const file = path.join(sessionsDir, "2026", "12", "18", `rollout-2026-12-18T09-00-00-${ID}.jsonl`);
  expect(findCodexResumeTarget(ID, [file], { sessionsDir })).toEqual({ by: "id" });
  expect(findCodexResumeTarget(ID, [file], { sessionsDir: path.join(tmp, "elsewhere") })).toBeNull();
  expect(findCodexResumeTarget("not-an-id", [file], { sessionsDir })).toBeNull();

  expect(resumeArgs(ID, { by: "id" }, false, "codex")).toEqual(["resume", ID]);
  expect(resumeArgs(ID, { by: "id" }, true, "codex")).toEqual(["fork", ID]);
  expect(resumeCommand(CWD, ["resume", ID], "linux", "codex")).toBe(`cd ${CWD} && codex resume ${ID}`);
  expect(resumeCommand("C:\\code\\notes", ["fork", ID], "win32", "codex")).toBe(`cd /d C:\\code\\notes && codex fork ${ID}`);
  expect(posixScript(CWD, ["resume", ID], "codex")).toContain(`codex "$RESUME_ARG0" "$RESUME_ARG1"`);
  expect(cmdScript("C:\\code", ["resume", ID], "codex")).toContain(`codex resume ${ID}`);
});

test("a handoff note names Codex and lists the files its patches changed", () => {
  const note = buildHandoff(
    { id: ID, title: "Word count", project_cwd: CWD, git_branch: "main", started_at: 0, ended_at: 0, agent: "codex" },
    [
      { kind: "prompt", text: "Add a word count", tool_name: null },
      { kind: "tool_use", text: "*** Begin Patch\n*** Update File: src/cli.ts\n*** Add File: src/count.ts\n*** End Patch", tool_name: "apply_patch" },
      { kind: "text", text: "Added it.", tool_name: null },
    ]
  );
  expect(note).toContain("# Handoff from an earlier Codex session");
  expect(note).toContain("- `src/cli.ts`\n- `src/count.ts`");
  expect(note).toContain("Codex's last reply:");
});
