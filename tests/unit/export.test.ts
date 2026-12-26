import { test, expect } from "vitest";
import { buildExport, exportFileName, fence, type ExportRow } from "../../lib/export";

const session = {
  id: "11111111-aaaa-4aaa-8aaa-000000000001",
  title: "Add checkout",
  project_cwd: "/Users/demo/code/shop-api",
  git_branch: "feature/checkout",
  started_at: Date.parse("2026-11-20T09:00:00Z"),
  ended_at: Date.parse("2026-11-20T10:30:00Z"),
};

let n = 0;
function row(uuid: string, role: string, kind: string, text: string, extra: Partial<ExportRow> = {}): ExportRow {
  n++;
  return {
    rowid: n,
    uuid,
    role,
    kind,
    text,
    tool_name: null,
    tool_use_id: null,
    is_error: 0,
    is_sidechain: 0,
    ts: Date.parse("2026-11-20T09:00:00Z") + n * 60_000,
    ...extra,
  };
}

const rows: ExportRow[] = [
  row("u1", "user", "prompt", "Add a checkout endpoint. My key is sk-ant-api03-abcdefghijklmnopqrstuv"),
  row("a1", "assistant", "thinking", "Need a route first."),
  row("a1", "assistant", "text", "Planning it."),
  row("a2", "assistant", "tool_use", '{"file_path":"/src/<checkout>.ts","old_string":"a"}', { tool_name: "Edit", tool_use_id: "t1" }),
  row("u2", "user", "tool_result", "The file was updated.", { tool_use_id: "t1" }),
  row("a3", "assistant", "tool_use", '{"command":"npm test"}', { tool_name: "Bash", tool_use_id: "t2" }),
  row("u3", "user", "tool_result", "1 failed\n```\nboom\n```", { tool_use_id: "t2", is_error: 1 }),
  row("a4", "assistant", "text", "Done."),
  row("u4", "user", "meta", "<command-name>/clear</command-name>"),
  row("s1", "user", "prompt", "Find the tests", { is_sidechain: 1 }),
  row("s2", "assistant", "text", "Found 3.", { is_sidechain: 1 }),
  row("u5", "user", "prompt", "Thanks"),
];

const plain = { showThinking: false, showMeta: false, tools: true };

test("writes the session details and the conversation, one heading per speaker", () => {
  const md = buildExport(session, rows, plain);
  expect(md).toMatch(/^# Add checkout\n\n- Project folder: `\/Users\/demo\/code\/shop-api`\n- Git branch: `feature\/checkout`\n/);
  expect(md).toContain("- Started: 2026-11-20 09:00 UTC\n- Ended: 2026-11-20 10:30 UTC");
  expect(md).toContain("## You · 2026-11-20 09:01 UTC\n\nAdd a checkout endpoint.");
  // Claude's text, tool calls and final reply sit under one heading.
  expect(md.match(/## Claude/g)).toHaveLength(1);
  expect(md).toContain("## You · 2026-11-20 09:12 UTC\n\nThanks\n");
  expect(md.endsWith("Thanks\n")).toBe(true);
});

test("always masks secrets", () => {
  const md = buildExport(session, rows, plain);
  expect(md).not.toContain("abcdefghijklmnopqrstuv");
  expect(md).toContain("sk-ant-•••");
});

test("folds each tool call and its result into a details block", () => {
  const md = buildExport(session, rows, plain);
  expect(md).toContain("<summary>Tool: Edit · /src/&lt;checkout&gt;.ts</summary>");
  expect(md).toContain('```json\n{\n  "file_path": "/src/<checkout>.ts",\n  "old_string": "a"\n}\n```');
  expect(md).toContain("Result:\n\n```\nThe file was updated.\n```");
  // A result with a fence inside gets a longer fence, and errors are marked.
  expect(md).toContain("<summary>Tool: Bash · npm test (error)</summary>");
  expect(md).toContain("Error:\n\n````\n1 failed\n```\nboom\n```\n````");
});

test("hides thinking, system messages and subagents unless asked, like the session page", () => {
  const md = buildExport(session, rows, plain);
  expect(md).not.toContain("Need a route first");
  expect(md).not.toContain("/clear");
  expect(md).not.toContain("Found 3.");

  const all = buildExport(session, rows, { showThinking: true, showMeta: true, tools: true });
  expect(all).toContain("> **Thinking**\n>\n> Need a route first.");
  expect(all).toContain("## System ·");
  expect(all).toContain("## Task for a subagent ·");
  expect(all).toContain("## Subagent ·");
  expect(all).toContain("Found 3.");
});

test("can leave tool calls out", () => {
  const md = buildExport(session, rows, { ...plain, tools: false });
  expect(md).not.toContain("<details>");
  expect(md).not.toContain("npm test");
  expect(md).toContain("Planning it.");
  expect(md).toContain("Done.");
});

test("handles an empty session and a missing title", () => {
  const md = buildExport({ ...session, title: null, git_branch: "HEAD", project_cwd: "?/x" }, [], plain);
  expect(md).toContain("# Untitled session");
  expect(md).not.toContain("Git branch");
  expect(md).toContain("- Project folder: `/x`");
  expect(md).toContain("_This session has no messages to show._");
});

test("names the file from the title and the session ID", () => {
  expect(exportFileName(session)).toBe("add-checkout-11111111.md");
  expect(exportFileName({ id: session.id, title: 'Fix "quotes" / ünïcode: résumé!' })).toBe("fix-quotes-unicode-resume-11111111.md");
  expect(exportFileName({ id: session.id, title: null })).toBe("session-11111111.md");
  expect(exportFileName({ id: session.id, title: "日本語" })).toBe("session-11111111.md");
});

test("fences are longer than any backtick run inside", () => {
  expect(fence("a")).toBe("```\na\n```");
  expect(fence("x ````` y")).toBe("``````\nx ````` y\n``````");
});

test("puts the user's tags and note under the header, with secrets masked", () => {
  const md = buildExport(
    { ...session, tags: ["bug", "payments"], note: "Retry logic next.\nKey sk-ant-api03-abcdefghijklmnopqrstuv" },
    rows,
    { showThinking: false, showMeta: false, tools: true }
  );
  expect(md).toContain("- Tags: `bug`, `payments`");
  expect(md).toContain("> **Note**\n>\n> Retry logic next.\n> Key ");
  expect(md).not.toContain("abcdefghijklmnopqrstuv");
});

test("leaves the tags line and note out when there are none", () => {
  const md = buildExport({ ...session, tags: [], note: "" }, rows, { showThinking: false, showMeta: false, tools: true });
  expect(md).not.toContain("- Tags:");
  expect(md).not.toContain("**Note**");
});
