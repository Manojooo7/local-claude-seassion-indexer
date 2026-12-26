import { test, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { claudeProjectsDir, findResumeTarget } from "../../services/resume-target";
import {
  isSessionId,
  quotePosix,
  resumeArgs,
  resumeCommand,
} from "../../lib/resume";

const ID = "11111111-aaaa-4aaa-8aaa-000000000001";

test("accepts only UUID session IDs", () => {
  expect(isSessionId(ID)).toBe(true);
  expect(isSessionId("abc; rm -rf ~")).toBe(false);
  expect(isSessionId(`${ID} --dangerously-skip-permissions`)).toBe(false);
});

test("builds resume and fork arguments", () => {
  expect(resumeArgs(ID, { by: "id" }, false)).toEqual(["--resume", ID]);
  expect(resumeArgs(ID, { by: "id" }, true)).toEqual(["--resume", ID, "--fork-session"]);
  expect(resumeArgs(ID, { by: "file", file: "/b/x.jsonl" }, true)).toEqual(["--resume", "/b/x.jsonl", "--fork-session"]);
});

test("quotes folders for the shell", () => {
  expect(quotePosix("/Users/demo/code")).toBe("/Users/demo/code");
  expect(quotePosix("/Users/demo/my code")).toBe("'/Users/demo/my code'");
  expect(quotePosix("/tmp/it's $HOME `x`")).toBe(`'/tmp/it'\\''s $HOME \`x\`'`);
  expect(resumeCommand("/Users/demo/my code", ["--resume", ID], "darwin")).toBe(`cd '/Users/demo/my code' && claude --resume ${ID}`);
  expect(resumeCommand("?/Users/demo/guess", ["--resume", ID], "linux")).toBe(`cd /Users/demo/guess && claude --resume ${ID}`);
  expect(resumeCommand("C:\\Users\\A B\\app", ["--resume", ID, "--fork-session"], "win32")).toBe(
    `cd /d "C:\\Users\\A B\\app" && claude --resume ${ID} --fork-session`
  );
});

test("uses CLAUDE_CONFIG_DIR when set", () => {
  expect(claudeProjectsDir({ CLAUDE_CONFIG_DIR: "/x/conf" })).toBe(path.join("/x/conf", "projects"));
  expect(claudeProjectsDir({})).toBe(path.join(os.homedir(), ".claude", "projects"));
});

test("finds the log by ID, then by path, else reports it gone", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "resume-target-"));
  const projects = path.join(tmp, "projects");
  const backup = path.join(tmp, "backup", `${ID}.jsonl`);
  fs.mkdirSync(path.join(projects, "-Users-demo"), { recursive: true });
  fs.mkdirSync(path.dirname(backup), { recursive: true });
  fs.writeFileSync(backup, "{}\n");

  // Only the backup copy exists: resume from its path.
  expect(findResumeTarget(ID, [backup], { projectsDir: projects })).toEqual({ by: "file", file: backup });
  // A subagent log of the session doesn't count.
  const sub = path.join(tmp, "backup", ID, "subagents", "agent-1.jsonl");
  expect(findResumeTarget(ID, [sub], { projectsDir: projects })).toBeNull();

  // Back in Claude Code's own folder: resume by ID.
  fs.writeFileSync(path.join(projects, "-Users-demo", `${ID}.jsonl`), "{}\n");
  expect(findResumeTarget(ID, [backup], { projectsDir: projects })).toEqual({ by: "id" });

  // Gone everywhere.
  fs.rmSync(tmp, { recursive: true });
  expect(findResumeTarget(ID, [backup], { projectsDir: projects })).toBeNull();
  expect(findResumeTarget("not-a-uuid", [], { projectsDir: projects })).toBeNull();
});
