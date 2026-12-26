import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { quotePosix } from "../lib/resume";

/**
 * Opens a new terminal window in `cwd` that runs `claude <args>` (or `codex <args>`).
 *
 * The page never sends a command: the server builds `args` itself from a session ID it has
 * checked, so the only thing this can ever run is `claude --resume … [--fork-session]` or
 * `codex resume|fork <id>`. The program is one of two fixed names, never user input.
 * The command goes into a small script in a private temp folder rather than through a shell
 * string, which keeps quoting simple for folder names with spaces or quotes.
 */
type Env = Record<string, string | undefined>;

export type Bin = "claude" | "codex";

export type Plan = { script: string; scriptName: string; cmd: string; args: string[]; verbatim?: boolean };

/** Script for macOS and Linux. Runs claude in the user's own login shell, so their PATH applies. */
export function posixScript(cwd: string, args: string[], bin: Bin = "claude"): string {
  const sh = '"${SHELL:-/bin/sh}"';
  return [
    "#!/bin/sh",
    'rm -f "$0"; rmdir "$(dirname "$0")" 2>/dev/null', // the script is single-use
    `cd ${quotePosix(cwd)} || exit 1`,
    // Passed through variables, so the inner shell needs no second layer of quoting.
    ...args.map((a, i) => `export RESUME_ARG${i}=${quotePosix(a)}`),
    `${sh} -lic ${quotePosix(`${bin} ${args.map((_, i) => `"$RESUME_ARG${i}"`).join(" ")}`)}`,
    // Keep the window open in the project folder after the program exits.
    `exec ${sh} -l`,
    "",
  ].join("\n");
}

export function cmdScript(cwd: string, args: string[], bin: Bin = "claude"): string {
  const esc = (s: string) => s.replace(/%/g, "%%"); // a batch file expands %…%
  return [
    "@echo off",
    `cd /d "${esc(cwd)}" || exit /b 1`,
    `${bin} ${args.map((a) => (/^[A-Za-z0-9_\\/.:-]+$/.test(a) ? a : `"${esc(a)}"`)).join(" ")}`,
    "",
  ].join("\r\n");
}

/** Linux terminals, in the order tried, with the flags that run a program in each. */
const LINUX: [string, string[]][] = [
  ["x-terminal-emulator", ["-e"]],
  ["gnome-terminal", ["--"]],
  ["konsole", ["-e"]],
  ["xfce4-terminal", ["-x"]],
  ["kitty", []],
  ["alacritty", ["-e"]],
  ["wezterm", ["start", "--"]],
  ["foot", []],
  ["xterm", ["-e"]],
];

export function onPath(bin: string, env: Env = process.env): boolean {
  return (env.PATH ?? "")
    .split(path.delimiter)
    .some((d) => d && fs.existsSync(path.join(d, bin)));
}

export function planLaunch(
  platform: NodeJS.Platform,
  cwd: string,
  args: string[],
  scriptPath: (name: string) => string,
  has: (bin: string) => boolean = onPath,
  env: Env = process.env,
  bin: Bin = "claude"
): Plan | { error: string } {
  if (platform === "darwin") {
    const scriptName = "resume.command";
    // `open` hands a .command file to the user's default terminal app (Terminal unless changed).
    return { script: posixScript(cwd, args, bin), scriptName, cmd: "open", args: [scriptPath(scriptName)] };
  }
  if (platform === "win32") {
    const scriptName = "resume.cmd";
    return {
      script: cmdScript(cwd, args, bin),
      scriptName,
      cmd: "cmd.exe",
      // `start ""` opens a new console window; /k keeps it open after claude exits.
      args: ["/c", "start", '""', "cmd.exe", "/k", `"${scriptPath(scriptName)}"`],
      verbatim: true,
    };
  }
  const scriptName = "resume.sh";
  const chosen = env.TERMINAL && has(env.TERMINAL) ? ([env.TERMINAL, ["-e"]] as [string, string[]]) : LINUX.find(([b]) => has(b));
  if (!chosen) {
    return { error: "No terminal app found. Set the TERMINAL environment variable, or copy the command instead." };
  }
  return { script: posixScript(cwd, args, bin), scriptName, cmd: chosen[0], args: [...chosen[1], scriptPath(scriptName)] };
}

export async function openTerminal(
  cwd: string,
  args: string[],
  platform: NodeJS.Platform = process.platform,
  bin: Bin = "claude"
): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "resume-"));
  const plan = planLaunch(platform, cwd, args, (name) => path.join(dir, name), onPath, process.env, bin);
  if ("error" in plan) throw new Error(plan.error);
  const file = path.join(dir, plan.scriptName);
  fs.writeFileSync(file, plan.script, { mode: 0o700 });

  await new Promise<void>((resolve, reject) => {
    const child = spawn(plan.cmd, plan.args, {
      cwd,
      detached: true,
      stdio: "ignore",
      windowsVerbatimArguments: plan.verbatim,
    });
    child.once("error", (e) => reject(new Error(`Could not start ${plan.cmd}: ${e.message}`)));
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}
