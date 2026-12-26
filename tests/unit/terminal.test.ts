import { test, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { cmdScript, planLaunch, posixScript } from "../../services/terminal";

const ID = "11111111-aaaa-4aaa-8aaa-000000000001";
const at = (name: string) => `/tmp/r/${name}`;

test("macOS hands a .command script to open", () => {
  const p = planLaunch("darwin", "/Users/demo", ["--resume", ID], at);
  expect(p).toMatchObject({ cmd: "open", args: ["/tmp/r/resume.command"] });
});

test("Linux picks the first terminal found, or $TERMINAL", () => {
  const has = (b: string) => b === "konsole" || b === "xterm" || b === "foot";
  expect(planLaunch("linux", "/home/d", [], at, has, {})).toMatchObject({ cmd: "konsole", args: ["-e", "/tmp/r/resume.sh"] });
  expect(planLaunch("linux", "/home/d", [], at, has, { TERMINAL: "foot" })).toMatchObject({ cmd: "foot", args: ["-e", "/tmp/r/resume.sh"] });
  expect(planLaunch("linux", "/home/d", [], at, () => false, {})).toHaveProperty("error");
});

test("Windows opens a new console with a .cmd script", () => {
  const p = planLaunch("win32", "C:\\code", ["--resume", ID], (n) => `C:\\Temp\\r\\${n}`);
  expect(p).toMatchObject({ cmd: "cmd.exe", verbatim: true });
  expect("args" in p && p.args.join(" ")).toBe('/c start "" cmd.exe /k "C:\\Temp\\r\\resume.cmd"');
  expect(cmdScript("C:\\100% code", ["--resume", "C:\\b k\\x.jsonl"])).toContain(
    'cd /d "C:\\100%% code" || exit /b 1\r\nclaude --resume "C:\\b k\\x.jsonl"'
  );
});

test.skipIf(process.platform === "win32")("the script runs claude in the folder with exactly the arguments given", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "terminal-script-"));
  const bin = path.join(tmp, "bin");
  const cwd = path.join(tmp, `it's a "folder" $HOME`);
  const out = path.join(tmp, "out.txt");
  fs.mkdirSync(bin);
  fs.mkdirSync(cwd);
  // A stand-in for claude that records where it ran and what it got.
  fs.writeFileSync(path.join(bin, "claude"), `#!/bin/sh\npwd > "${out}"\nfor a in "$@"; do echo "[$a]" >> "${out}"; done\n`, { mode: 0o755 });

  // A login shell sets PATH from the profile, as it would for the user.
  fs.writeFileSync(path.join(tmp, ".profile"), `export PATH="${bin}:$PATH"\n`);

  const odd = "/backup/a b/it's $x.jsonl";
  const dir = fs.mkdtempSync(path.join(tmp, "resume-"));
  const script = path.join(dir, "resume.sh");
  fs.writeFileSync(script, posixScript(cwd, ["--resume", odd, "--fork-session"]), { mode: 0o700 });
  const r = spawnSync("/bin/sh", [script], {
    input: "",
    env: { PATH: `${bin}:/usr/bin:/bin`, SHELL: "/bin/sh", HOME: tmp } as unknown as NodeJS.ProcessEnv,
    encoding: "utf8",
  });
  expect(r.status).toBe(0);
  expect(fs.readFileSync(out, "utf8")).toBe(`${cwd}\n[--resume]\n[${odd}]\n[--fork-session]\n`);
  // Single use: the script and its folder are gone.
  expect(fs.existsSync(dir)).toBe(false);
});
