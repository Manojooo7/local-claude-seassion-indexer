import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expandHome } from "./config";

/**
 * How Claude Code can find a session's log again:
 *  - id:   the log is in Claude Code's own projects folder, so `claude --resume <id>` finds it.
 *  - file: the log only exists somewhere else, such as a backup folder. `--resume` also takes
 *          the absolute path of a .jsonl transcript, so we pass that.
 * No target means the log is gone and the session can't be resumed or forked, only handed off.
 */
type Env = Record<string, string | undefined>;

export type ResumeTarget = { by: "id" } | { by: "file"; file: string };

/** Claude Code's session IDs are UUIDs. Anything else is refused before it reaches a command. */
export function isSessionId(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

/** Where Claude Code keeps its logs: $CLAUDE_CONFIG_DIR/projects, else ~/.claude/projects. */
export function claudeProjectsDir(env: Env = process.env): string {
  const base = env.CLAUDE_CONFIG_DIR ? expandHome(env.CLAUDE_CONFIG_DIR) : path.join(os.homedir(), ".claude");
  return path.join(base, "projects");
}

/**
 * Finds the log `claude --resume` should use.
 * `indexedFiles` are the paths the index read this session from (subagent logs are ignored).
 */
export function findResumeTarget(
  id: string,
  indexedFiles: string[],
  { projectsDir = claudeProjectsDir(), exists = fs.existsSync }: { projectsDir?: string; exists?: (p: string) => boolean } = {}
): ResumeTarget | null {
  if (!isSessionId(id)) return null;
  const name = `${id}.jsonl`;

  let dirs: fs.Dirent[] = [];
  try {
    dirs = fs.readdirSync(projectsDir, { withFileTypes: true });
  } catch {
    // No Claude Code folder on this machine (or a different one): fall back to indexed paths.
  }
  for (const d of dirs) if (d.isDirectory() && exists(path.join(projectsDir, d.name, name))) return { by: "id" };

  for (const f of indexedFiles) if (path.basename(f) === name && exists(f)) return { by: "file", file: f };
  return null;
}

/** Arguments for `claude`. `fork` continues as a copy: a new session ID, the original left as it was. */
export function resumeArgs(id: string, target: ResumeTarget, fork: boolean): string[] {
  return ["--resume", target.by === "id" ? id : target.file, ...(fork ? ["--fork-session"] : [])];
}

/** The project folder to run in. A cwd starting with "?" was guessed from the log folder's name. */
export function projectFolder(cwd: string): string {
  return cwd.replace(/^\?/, "");
}

/** Quotes one word for sh, bash, zsh and fish. */
export function quotePosix(s: string): string {
  return /^[A-Za-z0-9_\/.@%+=:,-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`;
}

/** Quotes one word for cmd.exe. Windows paths can't contain double quotes. */
export function quoteCmd(s: string): string {
  return /^[A-Za-z0-9_\\/.:@+=,-]+$/.test(s) ? s : `"${s}"`;
}

/** A command to paste into a terminal: go to the project folder, then resume. */
export function resumeCommand(cwd: string, args: string[], platform: NodeJS.Platform = process.platform): string {
  const dir = projectFolder(cwd);
  if (platform === "win32") return `cd /d ${quoteCmd(dir)} && claude ${args.map(quoteCmd).join(" ")}`;
  return `cd ${quotePosix(dir)} && claude ${args.map(quotePosix).join(" ")}`;
}
