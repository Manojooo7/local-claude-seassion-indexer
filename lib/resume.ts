// Building the commands that resume or fork a session. Pure: finding the log on disk is
// services/resume-target.ts.
import { AGENTS, agentOf } from "./agents";

/**
 * How Claude Code can find a session's log again:
 *  - id:   the log is in Claude Code's own projects folder, so `claude --resume <id>` finds it.
 *  - file: the log only exists somewhere else, such as a backup folder. `--resume` also takes
 *          the absolute path of a .jsonl transcript, so we pass that.
 * No target means the log is gone and the session can't be resumed or forked, only handed off.
 * Codex finds sessions by ID only, in its own sessions folder, so for Codex there is no `file`.
 */
export type ResumeTarget = { by: "id" } | { by: "file"; file: string };

/** Claude Code's and Codex's session IDs are UUIDs. Anything else is refused before it reaches a command. */
export function isSessionId(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

/** Arguments for `claude`. `fork` continues as a copy: a new session ID, the original left as it was. */
export function resumeArgs(id: string, target: ResumeTarget, fork: boolean, agent?: string): string[] {
  // `codex fork <id>` starts a new session from a copy, like Claude Code's --fork-session.
  if (agentOf(agent) === "codex") return [fork ? "fork" : "resume", id];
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
export function resumeCommand(
  cwd: string,
  args: string[],
  platform: NodeJS.Platform = process.platform,
  agent?: string
): string {
  const dir = projectFolder(cwd);
  const bin = AGENTS[agentOf(agent)].bin;
  if (platform === "win32") return `cd /d ${quoteCmd(dir)} && ${bin} ${args.map(quoteCmd).join(" ")}`;
  return `cd ${quotePosix(dir)} && ${bin} ${args.map(quotePosix).join(" ")}`;
}

/** Why a session can't be resumed, for when no resume target was found. */
export function cannotResumeReason(agent?: string): string {
  return agentOf(agent) === "codex"
    ? "Its log is not in Codex's sessions folder, so Codex can't resume this session."
    : "The original log is gone, so Claude Code can't resume this session.";
}
