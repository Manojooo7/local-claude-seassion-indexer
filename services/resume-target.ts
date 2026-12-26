// Looks on disk for a session's log, so Claude Code or Codex can resume it. The commands
// themselves are built in lib/resume.ts.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expandHome } from "./config";
import { agentOf } from "../lib/agents";
import { isSessionId, type ResumeTarget } from "../lib/resume";

type Env = Record<string, string | undefined>;

/** Where Claude Code keeps its logs: $CLAUDE_CONFIG_DIR/projects, else ~/.claude/projects. */
export function claudeProjectsDir(env: Env = process.env): string {
  const base = env.CLAUDE_CONFIG_DIR ? expandHome(env.CLAUDE_CONFIG_DIR) : path.join(os.homedir(), ".claude");
  return path.join(base, "projects");
}

/** Where Codex keeps its logs: $CODEX_HOME/sessions, else ~/.codex/sessions. */
export function codexSessionsDir(env: Env = process.env): string {
  const base = env.CODEX_HOME ? expandHome(env.CODEX_HOME) : path.join(os.homedir(), ".codex");
  return path.join(base, "sessions");
}

/** True if `file` is inside `dir`. */
const inside = (dir: string, file: string) => {
  const rel = path.relative(dir, file);
  return !!rel && !rel.startsWith("..") && !path.isAbsolute(rel);
};

/** Finds how `codex resume` can reach a session: only by ID, from a log in Codex's own folder. */
export function findCodexResumeTarget(
  id: string,
  indexedFiles: string[],
  { sessionsDir = codexSessionsDir(), exists = fs.existsSync }: { sessionsDir?: string; exists?: (p: string) => boolean } = {}
): ResumeTarget | null {
  if (!isSessionId(id)) return null;
  return indexedFiles.some((f) => inside(sessionsDir, f) && exists(f)) ? { by: "id" } : null;
}

/** The resume target for a session written by `agent` (Claude Code when left out). */
export function findAgentResumeTarget(agent: string | undefined, id: string, indexedFiles: string[]): ResumeTarget | null {
  return agentOf(agent) === "codex" ? findCodexResumeTarget(id, indexedFiles) : findResumeTarget(id, indexedFiles);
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
