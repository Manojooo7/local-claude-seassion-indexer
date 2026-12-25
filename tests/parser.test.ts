import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLine, toolLabel } from "../lib/parser";

const base = { uuid: "u1", sessionId: "s1", timestamp: "2026-01-02T03:04:05Z", cwd: "/repo", gitBranch: "main" };
const line = (o: object) => JSON.stringify({ ...base, ...o });

test("a typed prompt with string content", () => {
  const p = parseLine(line({ type: "user", message: { role: "user", content: "Fix the bug" } }));
  assert.equal(p?.type, "message");
  if (p?.type !== "message") return;
  assert.equal(p.role, "user");
  assert.equal(p.ts, Date.parse("2026-01-02T03:04:05Z"));
  assert.equal(p.cwd, "/repo");
  assert.deepEqual(p.blocks, [{ index: 0, kind: "prompt", text: "Fix the bug" }]);
});

test("injected command output and isMeta lines are meta, not prompts", () => {
  for (const o of [
    { type: "user", message: { role: "user", content: "<command-name>/clear</command-name>" } },
    { type: "user", isMeta: true, message: { role: "user", content: "Caveat: generated" } },
  ]) {
    const p = parseLine(line(o));
    assert.equal(p?.type === "message" && p.blocks[0].kind, "meta");
  }
});

test("assistant blocks: text, thinking, tool_use; empty blocks dropped", () => {
  const p = parseLine(
    line({
      type: "assistant",
      message: {
        role: "assistant",
        content: [
          { type: "thinking", thinking: "hmm" },
          { type: "thinking", thinking: "" },
          { type: "text", text: "Done" },
          { type: "tool_use", id: "t1", name: "Bash", input: { command: "ls" } },
          { type: "something_new", foo: 1 },
        ],
      },
    })
  );
  assert.equal(p?.type, "message");
  if (p?.type !== "message") return;
  assert.deepEqual(
    p.blocks.map((b) => [b.index, b.kind]),
    [[0, "thinking"], [2, "text"], [3, "tool_use"]]
  );
  assert.equal(p.blocks[2].toolName, "Bash");
  assert.equal(p.blocks[2].toolUseId, "t1");
});

test("tool results: string or block content, errors flagged", () => {
  const p = parseLine(
    line({
      type: "user",
      message: {
        role: "user",
        content: [
          { type: "tool_result", tool_use_id: "t1", content: "ok" },
          { type: "tool_result", tool_use_id: "t2", is_error: true, content: [{ type: "text", text: "boom" }, { type: "image" }] },
        ],
      },
    })
  );
  if (p?.type !== "message") return assert.fail("expected message");
  assert.equal(p.blocks[0].text, "ok");
  assert.equal(p.blocks[1].text, "boom\n[image]");
  assert.equal(p.blocks[1].isError, true);
});

test("side-chain flag is kept", () => {
  const p = parseLine(line({ type: "assistant", isSidechain: true, message: { content: "sub" } }));
  assert.equal(p?.type === "message" && p.isSidechain, true);
});

test("huge blocks are truncated", () => {
  const p = parseLine(line({ type: "user", message: { content: "x".repeat(150_000) } }));
  if (p?.type !== "message") return assert.fail("expected message");
  assert.ok(p.blocks[0].text.length < 101_000);
  assert.match(p.blocks[0].text, /truncated 50000 characters/);
});

test("titles, summaries and context lines", () => {
  assert.deepEqual(parseLine(JSON.stringify({ type: "ai-title", aiTitle: "T", sessionId: "s1" })), {
    type: "title",
    sessionId: "s1",
    title: "T",
  });
  assert.equal(parseLine(JSON.stringify({ type: "summary", summary: "S", leafUuid: "x" }))?.type, "summary");
  assert.equal(parseLine(JSON.stringify({ type: "queue-operation", sessionId: "s1", cwd: "/r" }))?.type, "context");
  assert.equal(parseLine(JSON.stringify({ type: "queue-operation" }))?.type, "skip");
});

test("unreadable lines return null, odd shapes are skipped", () => {
  assert.equal(parseLine("{not json"), null);
  assert.equal(parseLine("[1,2]"), null);
  assert.equal(parseLine(line({ type: "user" }))?.type, "skip"); // no message
  assert.equal(parseLine(JSON.stringify({ type: "user", message: { content: "hi" } }))?.type, "skip"); // no uuid
});

test("toolLabel picks a readable hint", () => {
  assert.equal(toolLabel("Bash", JSON.stringify({ command: "npm  test\n--watch" })), "Bash · npm test --watch");
  assert.equal(toolLabel("Read", JSON.stringify({ file_path: "/a/b.ts" })), "Read · /a/b.ts");
  assert.equal(toolLabel("Thing", "{truncated"), "Thing");
  assert.ok(toolLabel("Bash", JSON.stringify({ command: "y".repeat(200) })).endsWith("…"));
});
