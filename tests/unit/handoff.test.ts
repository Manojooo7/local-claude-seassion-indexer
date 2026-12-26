import { test, expect } from "vitest";
import { buildHandoff, changedFile, LIMITS, type HandoffInput } from "../../lib/handoff";

const session = {
  id: "11111111-aaaa-4aaa-8aaa-000000000001",
  title: "Add checkout",
  project_cwd: "/Users/demo/code/shop-api",
  git_branch: "feature/checkout",
  started_at: Date.parse("2026-11-20T09:00:00Z"),
  ended_at: Date.parse("2026-11-21T10:00:00Z"),
};
const prompt = (text: string): HandoffInput => ({ kind: "prompt", text, tool_name: null });
const reply = (text: string): HandoffInput => ({ kind: "text", text, tool_name: null });
const edit = (file: string): HandoffInput => ({ kind: "tool_use", text: JSON.stringify({ file_path: file, old_string: "a" }, null, 2), tool_name: "Edit" });

test("sums up prompts, changed files and the last reply", () => {
  const note = buildHandoff(session, [
    prompt("Add a checkout endpoint"),
    reply("Planning it."),
    edit("/Users/demo/code/shop-api/src/checkout.ts"),
    edit("/Users/demo/code/shop-api/src/checkout.ts"),
    { kind: "tool_use", text: '{\n  "notebook_path": "/n/a b.ipynb"\n}', tool_name: "NotebookEdit" },
    prompt("Now add tests\nfor the refund path"),
    reply("Added tests.\n\nAll green."),
  ]);
  expect(note).toContain("- Project folder: `/Users/demo/code/shop-api`");
  expect(note).toContain("- Git branch: `feature/checkout`");
  expect(note).toContain("- When: 2026-11-20 to 2026-11-21");
  expect(note).toContain("1. Add a checkout endpoint\n2. Now add tests\n   for the refund path");
  expect(note).toContain("## Files changed\n\n- `/Users/demo/code/shop-api/src/checkout.ts`\n- `/n/a b.ipynb`\n");
  expect(note).toContain("> Added tests.\n>\n> All green.");
  expect(note).not.toContain("Planning it.");
});

test("always masks secrets, because the note leaves the app", () => {
  const note = buildHandoff(session, [prompt("Use ANTHROPIC_API_KEY=sk-ant-api03-abcdefghijklmnopqrstuvwxyz please"), reply("ok ghp_abcdefghijklmnopqrstuvwxyz0123")]);
  expect(note).not.toMatch(/sk-ant-api03-abc/);
  expect(note).not.toMatch(/ghp_abcdef/);
  expect(note).toContain("•••");
});

test("keeps long sessions short", () => {
  const many = Array.from({ length: 40 }, (_, i) => prompt(`step ${i + 1} ` + "x".repeat(i === 39 ? 5000 : 10)));
  const note = buildHandoff(session, many);
  expect(note).toContain("1. step 1 ");
  expect(note).toContain(`3. step 3 `);
  expect(note).not.toContain("4. step 4 ");
  expect(note).toContain(`… ${40 - LIMITS.firstPrompts - LIMITS.lastPrompts} more prompts in between …`);
  expect(note).toContain("40. step 40 ");
  expect(note.length).toBeLessThan(5000);
});

test("handles a session with nothing recorded and a guessed folder", () => {
  const note = buildHandoff({ ...session, project_cwd: "?/Users/demo/guess", git_branch: "HEAD", title: null }, []);
  expect(note).toContain("- Title: Untitled");
  expect(note).toContain("`/Users/demo/guess`");
  expect(note).not.toContain("Git branch");
  expect(note).toContain("No prompts were recorded.");
});

test("reads the changed file from clipped JSON", () => {
  expect(changedFile('{\n  "file_path": "/a/\\"q\\".ts",\n  "content": "…')).toBe('/a/"q".ts');
  expect(changedFile('{ "command": "ls" }')).toBeUndefined();
});
