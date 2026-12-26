import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import type { AgentId } from "../lib/agents";
import { isCodexLog } from "../lib/codex-parser";

export type Source = {
  id: string;
  label: string;
  path: string; // as the user typed it, e.g. "~/.claude/projects"
  enabled: boolean;
};

export type Config = {
  sources: Source[];
  redactSecrets: boolean;
  autoScanSeconds: number; // 0 turns background rescans off
  /**
   * Default folders already offered, by agent. A default is added once when its folder
   * exists, such as Codex's for someone who started using Codex later, and never again
   * after the user removes it.
   */
  defaultsAdded: AgentId[];
};

export const DEFAULT_HOME = "~/.sessiondex";
/** The folder used before the app was renamed to Sessiondex. Moved to DEFAULT_HOME on first start. */
export const LEGACY_HOME = "~/.claude-history";

let resolvedHome: string | undefined;

/**
 * Where the app keeps config.json and index.db. Override with SESSIONDEX_HOME
 * (CLAUDE_HISTORY_HOME, the old name, still works).
 */
export function dataHome(): string {
  const fromEnv = process.env.SESSIONDEX_HOME || process.env.CLAUDE_HISTORY_HOME;
  if (fromEnv) return expandHome(fromEnv);
  resolvedHome ??= migrateLegacyHome(expandHome(DEFAULT_HOME), expandHome(LEGACY_HOME));
  return resolvedHome;
}

/**
 * Move the old data folder to its new name, once. The index can hold sessions whose
 * .jsonl logs are already gone, so this never starts an empty folder while the old
 * one still has data: if the move fails, keep using the old folder.
 */
export function migrateLegacyHome(home: string, legacy: string): string {
  if (fs.existsSync(home) || !fs.existsSync(legacy)) return home;
  try {
    fs.renameSync(legacy, home);
    console.log(`[sessiondex] moved your data from ${legacy} to ${home}`);
    return home;
  } catch (e) {
    console.warn(`[sessiondex] could not move ${legacy} to ${home}, still using ${legacy}:`, e);
    return legacy;
  }
}

export function expandHome(p: string): string {
  const t = p.trim();
  if (t === "~") return os.homedir();
  if (t.startsWith("~/") || t.startsWith("~\\")) return path.join(os.homedir(), t.slice(2));
  return path.resolve(t);
}

const configFile = () => path.join(dataHome(), "config.json");

/** Where Codex keeps its logs: $CODEX_HOME/sessions, else ~/.codex/sessions. As typed, so Settings shows it short. */
export function codexSessionsPath(env: Record<string, string | undefined> = process.env): string {
  return env.CODEX_HOME ? path.join(env.CODEX_HOME, "sessions") : "~/.codex/sessions";
}

/** Each tool's usual log folder, with the label a new source gets. */
function defaultSources(): { agent: AgentId; label: string; path: string }[] {
  return [
    { agent: "claude", label: "Claude Code", path: "~/.claude/projects" },
    { agent: "codex", label: "Codex", path: codexSessionsPath() },
  ];
}

/**
 * Adds each default folder that exists and was not offered before. Returns true if the
 * config changed. A folder already added by hand is only marked as offered.
 */
export function addDefaultSources(cfg: Config, exists: (p: string) => boolean = (p) => fs.existsSync(expandHome(p))): boolean {
  let changed = false;
  for (const d of defaultSources()) {
    if (cfg.defaultsAdded.includes(d.agent) || !exists(d.path)) continue;
    cfg.defaultsAdded.push(d.agent);
    changed = true;
    if (cfg.sources.some((s) => expandHome(s.path) === expandHome(d.path))) continue;
    cfg.sources.push({ id: newId(), label: d.label, path: d.path, enabled: true });
  }
  return changed;
}

function defaults(): Config {
  return { sources: [], redactSecrets: true, autoScanSeconds: 60, defaultsAdded: [] };
}

export function readConfig(): Config {
  const file = configFile();
  let cfg: Config;
  if (!fs.existsSync(file)) {
    cfg = defaults();
  } else {
    let raw: Record<string, unknown>;
    try {
      raw = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      throw new Error(`Could not parse ${file}. Fix or delete it to start fresh.`);
    }
    const d = defaults();
    cfg = {
      sources: Array.isArray(raw.sources) ? raw.sources : d.sources,
      redactSecrets: typeof raw.redactSecrets === "boolean" ? raw.redactSecrets : d.redactSecrets,
      autoScanSeconds: Number.isFinite(raw.autoScanSeconds) ? (raw.autoScanSeconds as number) : d.autoScanSeconds,
      // Configs from before Codex support were set up with Claude Code's folder only.
      defaultsAdded: Array.isArray(raw.defaultsAdded) ? (raw.defaultsAdded as AgentId[]) : ["claude"],
    };
  }
  // A tool's folder that turns up later (someone starts using Codex) is added to an existing
  // config only in the default data folder. A data folder chosen with SESSIONDEX_HOME, such
  // as a test's or a second index, keeps exactly the folders it was given.
  const isNew = !fs.existsSync(file);
  const customHome = Boolean(process.env.SESSIONDEX_HOME || process.env.CLAUDE_HISTORY_HOME);
  if (((isNew || !customHome) && addDefaultSources(cfg)) || isNew) writeConfig(cfg);
  return cfg;
}

export function writeConfig(cfg: Config) {
  fs.mkdirSync(dataHome(), { recursive: true });
  const file = configFile();
  // Write to a temp file then rename, so a crash never leaves a half-written config.
  fs.writeFileSync(file + ".tmp", JSON.stringify(cfg, null, 2));
  fs.renameSync(file + ".tmp", file);
}

export function newId() {
  return crypto.randomBytes(4).toString("hex");
}

export type SourceKind = "projects-root" | "project-folder" | "codex-sessions" | "empty" | "missing" | "not-a-folder";

/** Claude Code names a log <session id>.jsonl; Codex names it rollout-<time>-<session id>.jsonl. */
const isClaudeLog = (e: fs.Dirent) => e.isFile() && e.name.endsWith(".jsonl") && !isCodexLog(e.name);

/**
 * Work out what a path points at:
 *  - projects-root:  subfolders containing .jsonl files (like ~/.claude/projects)
 *  - project-folder: .jsonl files directly inside
 *  - codex-sessions: Codex rollout logs, in this folder or up to four levels down
 *    (~/.codex/sessions/YYYY/MM/DD, or ~/.codex itself)
 * `dirs` are the folders whose logs a scan reads, and `agent` the tool that wrote them.
 */
export function detectSource(p: string): { kind: SourceKind; dirs: string[]; sessionFiles: number; agent: AgentId } {
  const abs = expandHome(p);
  const none = (kind: SourceKind) => ({ kind, dirs: [], sessionFiles: 0, agent: "claude" as AgentId });
  let st: fs.Stats;
  try {
    st = fs.statSync(abs);
  } catch {
    return none("missing");
  }
  if (!st.isDirectory()) return none("not-a-folder");

  const entries = safeReaddir(abs);
  const direct = entries.filter(isClaudeLog).length;
  if (direct > 0) return { kind: "project-folder", dirs: [abs], sessionFiles: direct, agent: "claude" };

  const dirs: string[] = [];
  let count = 0;
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const sub = path.join(abs, e.name);
    const n = safeReaddir(sub).filter(isClaudeLog).length;
    if (n > 0) {
      dirs.push(sub);
      count += n;
    }
  }
  if (dirs.length) return { kind: "projects-root", dirs, sessionFiles: count, agent: "claude" };

  const codex = codexDirs(abs, entries);
  return codex.files ? { kind: "codex-sessions", dirs: codex.dirs, sessionFiles: codex.files, agent: "codex" } : none("empty");
}

/** Folders holding Codex rollout logs, from `root` down to four levels (sessions/YYYY/MM/DD). */
function codexDirs(root: string, rootEntries: fs.Dirent[]): { dirs: string[]; files: number } {
  const dirs: string[] = [];
  let files = 0;
  const walk = (dir: string, entries: fs.Dirent[], depth: number) => {
    const n = entries.filter((e) => e.isFile() && isCodexLog(e.name)).length;
    if (n) {
      dirs.push(dir);
      files += n;
    }
    if (depth >= 4) return;
    for (const e of entries) {
      if (!e.isDirectory() || e.name.startsWith(".") || e.name === "node_modules") continue;
      const sub = path.join(dir, e.name);
      walk(sub, safeReaddir(sub), depth + 1);
    }
  };
  walk(root, rootEntries, 0);
  return { dirs: dirs.sort(), files };
}

function safeReaddir(dir: string): fs.Dirent[] {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}
