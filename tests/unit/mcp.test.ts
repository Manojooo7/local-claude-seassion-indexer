// The local MCP server: the protocol layer, and its tools against logs written here.
import { test, expect, describe, beforeAll, afterAll, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { MARK_START, MARK_END } from "../../lib/markers";
import { createHandler, checkArgs, parseLine, PROTOCOL_VERSIONS, type Tool } from "../../lib/mcp-protocol";

vi.mock("server-only", () => ({}));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sessiondex-mcp-"));
const home = path.join(tmp, "data");
const logs = path.join(tmp, "logs");
process.env.SESSIONDEX_HOME = home; // must be set before the modules below are loaded

const SECRET = "sk-ant-api03-" + "Q".repeat(40);
const DEPLOY = "aaaaaaaa-0000-4000-8000-00000000000a"; // in "shop", mentions a secret
const LOGIN = "bbbbbbbb-0000-4000-8000-00000000000b"; // in "shop-api", edits src/login.ts
const LONG = "aaaaaaaa-1111-4000-8000-0000000000cc"; // in "blog", long enough to read in parts; shares a start with DEPLOY

const echo: Tool = {
  name: "echo",
  title: "Echo",
  description: "Says it back",
  inputSchema: {
    type: "object",
    properties: { text: { type: "string" }, n: { type: "integer", minimum: 1, maximum: 3 }, mode: { type: "string", enum: ["a", "b"] } },
    required: ["text"],
  },
  run: (a) => (a.text === "boom" ? Promise.reject(new Error("kaboom")) : { text: String(a.text) }),
};
const handle = createHandler({ name: "t", version: "1.0.0", instructions: "hi" }, [echo]);
const rpc = (id: number, method: string, params?: object) => handle({ jsonrpc: "2.0", id, method, params });

describe("protocol", () => {
  test("initialize agrees on the client's version when it is known, else offers the newest", async () => {
    const r = (await rpc(1, "initialize", { protocolVersion: "2025-03-26", capabilities: {} })) as { result: any };
    expect(r.result).toMatchObject({ protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "t" }, instructions: "hi" });
    const r2 = (await rpc(2, "initialize", { protocolVersion: "1999-01-01" })) as { result: any };
    expect(r2.result.protocolVersion).toBe(PROTOCOL_VERSIONS[0]);
  });

  test("notifications and client responses get no answer", async () => {
    expect(await handle({ jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
    expect(await handle({ jsonrpc: "2.0", id: 5, result: {} })).toBeNull();
  });

  test("lists tools as read-only", async () => {
    const r = (await rpc(3, "tools/list")) as { result: any };
    expect(r.result.tools).toHaveLength(1);
    expect(r.result.tools[0]).toMatchObject({ name: "echo", annotations: { readOnlyHint: true } });
    expect(r.result.tools[0].run).toBeUndefined();
  });

  test("calls a tool, and reports bad arguments and failures as tool errors", async () => {
    const call = async (args: object) => ((await rpc(4, "tools/call", { name: "echo", arguments: args })) as { result: any }).result;
    expect(await call({ text: "hello" })).toEqual({ content: [{ type: "text", text: "hello" }], isError: false });
    expect((await call({})).content[0].text).toMatch(/"text" is required/);
    expect((await call({ text: "x", n: 1.5 })).content[0].text).toMatch(/integer/);
    expect((await call({ text: "x", n: 9 })).content[0].text).toMatch(/at most 3/);
    expect((await call({ text: "x", mode: "c" })).content[0].text).toMatch(/one of: a, b/);
    expect((await call({ text: "x", nope: 1 })).content[0].text).toMatch(/Unknown argument "nope"/);
    const boom = await call({ text: "boom" });
    expect(boom.isError).toBe(true);
    expect(boom.content[0].text).toMatch(/kaboom/);
  });

  test("unknown methods and tools are protocol errors", async () => {
    expect(await rpc(6, "resources/list")).toMatchObject({ id: 6, error: { code: -32601 } });
    expect(await rpc(7, "tools/call", { name: "nope" })).toMatchObject({ id: 7, error: { code: -32602 } });
    expect(await handle({ id: 8, method: "ping" })).toMatchObject({ id: 8, error: { code: -32600 } });
    expect(await rpc(9, "ping")).toEqual({ jsonrpc: "2.0", id: 9, result: {} });
  });

  test("answers a batch, and a line that isn't JSON", async () => {
    const out = await handle([
      { jsonrpc: "2.0", id: 1, method: "ping" },
      { jsonrpc: "2.0", method: "notifications/initialized" },
    ]);
    expect(out).toEqual([{ jsonrpc: "2.0", id: 1, result: {} }]);
    expect(parseLine("   ")).toBeNull();
    expect(parseLine("{oops")).toEqual({ error: { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } } });
  });

  test("checkArgs lets optional fields be left out or null", () => {
    expect(checkArgs(echo.inputSchema, { text: "x", n: null })).toBeNull();
  });
});

function write(project: string, sid: string, ts: string, turns: { prompt: string; reply: string; tools?: { name: string; input: object }[] }[]) {
  const cwd = `/work/${project}`;
  const lines: object[] = [];
  turns.forEach((t, i) => {
    const base = { sessionId: sid, timestamp: new Date(Date.parse(ts) + i * 60_000).toISOString(), cwd, isSidechain: false };
    lines.push({ ...base, type: "user", uuid: `${sid}-u${i}`, message: { role: "user", content: t.prompt } });
    lines.push({
      ...base,
      type: "assistant",
      uuid: `${sid}-a${i}`,
      message: {
        role: "assistant",
        content: [
          { type: "text", text: t.reply },
          ...(t.tools ?? []).map((x, j) => ({ type: "tool_use", id: `${sid}-t${i}-${j}`, name: x.name, input: x.input })),
        ],
      },
    });
  });
  const dir = path.join(logs, `-work-${project}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${sid}.jsonl`), lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
}

describe("tools", () => {
  let tools: typeof import("../../services/mcp-tools");
  let db: typeof import("../../services/db").db;
  const run = async (name: string, args: Record<string, unknown> = {}) => {
    const t = tools.TOOLS.find((x) => x.name === name)!;
    expect(checkArgs(t.inputSchema, args)).toBeNull();
    return t.run(args);
  };

  beforeAll(async () => {
    write("shop", DEPLOY, "2026-12-20T10:00:00Z", [
      {
        prompt: `deploy the shop with key ${SECRET} please`,
        reply: `${"Some long preamble about the deploy pipeline. ".repeat(20)}Deployed with ANTHROPIC_API_KEY=${SECRET} and it worked.`,
      },
    ]);
    write("shop-api", LOGIN, "2026-12-10T10:00:00Z", [
      { prompt: "fix the login redirect", reply: "Fixed the login redirect.", tools: [{ name: "Edit", input: { file_path: "/work/shop-api/src/login.ts", old_string: "a", new_string: "b" } }] },
    ]);
    write(
      "blog",
      LONG,
      "2026-12-01T10:00:00Z",
      Array.from({ length: 40 }, (_, i) => ({ prompt: `write paragraph ${i}`, reply: `Paragraph ${i}. ` + "Lorem ipsum dolor sit amet. ".repeat(20) }))
    );
    fs.mkdirSync(home, { recursive: true });
    fs.writeFileSync(
      path.join(home, "config.json"),
      // Masking is off for display: what the tools return must be masked anyway.
      JSON.stringify({ sources: [{ id: "a", label: "Logs", path: logs, enabled: true }], redactSecrets: false, autoScanSeconds: 0 })
    );
    const { ingestAll } = await import("../../services/ingest");
    tools = await import("../../services/mcp-tools");
    ({ db } = await import("../../services/db"));
    await ingestAll();
  });
  afterAll(() => {
    db().close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  test("search finds prompts and replies, with secrets masked", async () => {
    const r = await run("search_history", { query: "deploy" });
    expect(r.isError).toBeFalsy();
    expect(r.text).toContain(DEPLOY);
    expect(r.text).toContain("/work/shop");
    expect(r.text).not.toContain("QQQQQQQQ");
    expect(r.text).toContain("sk-ant-•••");
  });

  test("an excerpt is cut around the match after masking, so a secret is never cut in half", () => {
    const text = "x ".repeat(400) + `token ${SECRET} here ` + "y ".repeat(400);
    const e = tools.excerpt(text, "here", 60);
    expect(e).toContain("sk-ant-•••");
    expect(e).not.toMatch(/Q{4}/);
    expect(e.startsWith("… ")).toBe(true);
    expect(e.endsWith(" …")).toBe(true);
    // The FTS highlight markers never leak out.
    expect(tools.excerpt(`${MARK_START}hit${MARK_END} me`, "hit")).toBe("hit me");
  });

  test("search filters by project, by folder or name, and says when a name is ambiguous", async () => {
    expect((await run("search_history", { query: "login", project: "shop-api" })).text).toContain(LOGIN);
    expect((await run("search_history", { query: "deploy", project: "/work/shop/" })).text).toContain(DEPLOY);
    expect((await run("search_history", { query: "login", project: "shop-" })).text).toContain(LOGIN); // part of a folder
    const two = await run("list_sessions", { project: "/work/sh" });
    expect(two.isError).toBe(true);
    expect(two.text).toMatch(/matches 2 projects/);
    expect((await run("list_sessions", { project: "nowhere" })).text).toMatch(/No project matches/);
  });

  test("search with no matches suggests tool output", async () => {
    expect((await run("search_history", { query: "zzzzzz" })).text).toMatch(/No matches.*include_tool_calls/);
  });

  test("lists sessions and projects", async () => {
    const all = await run("list_sessions");
    expect(all.text.indexOf(DEPLOY)).toBeLessThan(all.text.indexOf(LOGIN)); // most recent first
    expect((await run("list_sessions", { file: "login.ts" })).text).toContain(LOGIN);
    expect((await run("list_sessions", { file: "login.ts" })).text).not.toContain(DEPLOY);
    const p = await run("list_projects");
    expect(p.text).toMatch(/3 projects, 3 sessions/);
    expect(p.text).toContain("/work/blog");
  });

  test("reads a session by an ID prefix, as a summary with masked secrets", async () => {
    const r = await run("read_session", { session_id: DEPLOY.slice(0, 12) });
    expect(r.text).toMatch(/^# Summary of an earlier session/);
    expect(r.text).not.toMatch(/wait for my next instruction/);
    expect(r.text).toContain("deploy the shop");
    expect(r.text).not.toMatch(/Q{8}/);
    expect(r.text).toContain(`http://127.0.0.1:3210/s/${DEPLOY}`);
  });

  test("an ID prefix must be 8 characters or more and pick out one session", async () => {
    expect((await run("read_session", { session_id: DEPLOY.slice(0, 30) })).text).toContain("deploy the shop");
    expect((await run("read_session", { session_id: "aaaaaaaa" })).text).toMatch(/More than one session/);
    expect((await run("read_session", { session_id: "aaaaaaa" })).text).toMatch(/at least its first 8/);
    expect((await run("read_session", { session_id: "aaaaaaa%" })).text).toMatch(/No session has the ID/); // % is plain text
  });

  test("reads a whole session in parts, ending each part at a line break", async () => {
    const first = await run("read_session", { session_id: LONG, mode: "full", max_chars: 2000 });
    expect(first.text).toContain("write paragraph 0");
    const m = first.text.match(/offset: (\d+)/);
    expect(m).not.toBeNull();
    const next = Number(m![1]);
    expect(next).toBeLessThanOrEqual(2000);
    const body = first.text.slice(0, first.text.indexOf("\n\n[Characters"));
    expect(body.endsWith("\n")).toBe(true);
    let offset = next;
    let last = "";
    for (let i = 0; i < 50 && offset; i++) {
      last = (await run("read_session", { session_id: LONG, mode: "full", offset, max_chars: 2000 })).text;
      const n = last.match(/offset: (\d+)/);
      offset = n ? Number(n[1]) : 0;
    }
    expect(last).toContain("Paragraph 39.");
    expect(last).toMatch(/End of session/);
    expect((await run("read_session", { session_id: LONG, mode: "full", offset: 10_000_000 })).isError).toBe(true);
  });

  test("a full read masks secrets even with masking turned off for display", async () => {
    const r = await run("read_session", { session_id: DEPLOY, mode: "full" });
    expect(r.text).toContain("ANTHROPIC_API_KEY=•••");
    expect(r.text).not.toMatch(/Q{8}/);
  });

  test("file history lists a file's sessions, or the files that match", async () => {
    const one = await run("file_history", { path: "src/login.ts" });
    expect(one.text).toContain("/work/shop-api/src/login.ts: 1 session");
    expect(one.text).toContain("changed it 1×");
    expect((await run("file_history", { path: "nothing.txt" })).text).toMatch(/No session/);
  });
});

test("the stdio server writes only protocol messages to stdout", async () => {
  const { spawn } = await import("node:child_process");
  const { createRequire } = await import("node:module");
  const cli = createRequire(import.meta.url).resolve("tsx/cli");
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), "sessiondex-mcp-stdio-"));
  const child = spawn(process.execPath, [cli, "--conditions=react-server", "scripts/mcp.ts"], {
    env: { ...process.env, SESSIONDEX_HOME: empty },
  });
  let out = "";
  child.stdout.on("data", (d) => (out += d));
  child.stdin.end(
    [
      { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {} } },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "list_projects", arguments: {} } },
    ]
      .map((m) => JSON.stringify(m))
      .join("\n") + "\n"
  );
  const code = await new Promise((r) => child.on("exit", r));
  fs.rmSync(empty, { recursive: true, force: true });
  expect(code).toBe(0);
  const msgs = out.trim().split("\n").map((l) => JSON.parse(l));
  expect(msgs.map((m) => m.id)).toEqual([1, 2]);
  expect(msgs[0].result.serverInfo.name).toBe("sessiondex");
  expect(msgs[1].result.content[0].text).toMatch(/index is empty/);
}, 60_000);

test("setup commands quote the app folder for the shell they run in", async () => {
  const { mcpAddCommand } = await import("../../lib/mcp-setup");
  expect(mcpAddCommand("claude", "/Users/me/sessiondex", "darwin")).toBe(
    "claude mcp add --scope user sessiondex -- npm --prefix /Users/me/sessiondex run --silent mcp"
  );
  expect(mcpAddCommand("codex", "/home/me/my apps/sessiondex", "linux")).toBe(
    "codex mcp add sessiondex -- npm --prefix '/home/me/my apps/sessiondex' run --silent mcp"
  );
  expect(mcpAddCommand("claude", "C:\\Users\\me\\sessiondex", "win32")).toBe(
    "claude mcp add --scope user sessiondex -- cmd /c npm --prefix C:\\Users\\me\\sessiondex run --silent mcp"
  );
});
