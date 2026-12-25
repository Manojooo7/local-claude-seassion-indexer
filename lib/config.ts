import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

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

function defaults(): Config {
  const def = path.join(os.homedir(), ".claude", "projects");
  return {
    sources: fs.existsSync(def)
      ? [{ id: newId(), label: "Claude Code", path: "~/.claude/projects", enabled: true }]
      : [],
    redactSecrets: true,
    autoScanSeconds: 60,
  };
}

export function readConfig(): Config {
  const file = configFile();
  if (!fs.existsSync(file)) {
    const cfg = defaults();
    writeConfig(cfg);
    return cfg;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    const d = defaults();
    return {
      sources: Array.isArray(raw.sources) ? raw.sources : d.sources,
      redactSecrets: typeof raw.redactSecrets === "boolean" ? raw.redactSecrets : d.redactSecrets,
      autoScanSeconds: Number.isFinite(raw.autoScanSeconds) ? raw.autoScanSeconds : d.autoScanSeconds,
    };
  } catch {
    throw new Error(`Could not parse ${file}. Fix or delete it to start fresh.`);
  }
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

export type SourceKind = "projects-root" | "project-folder" | "empty" | "missing" | "not-a-folder";

/**
 * Work out what a path points at:
 *  - projects-root:  subfolders containing .jsonl files (like ~/.claude/projects)
 *  - project-folder: .jsonl files directly inside
 */
export function detectSource(p: string): { kind: SourceKind; dirs: string[]; sessionFiles: number } {
  const abs = expandHome(p);
  let st: fs.Stats;
  try {
    st = fs.statSync(abs);
  } catch {
    return { kind: "missing", dirs: [], sessionFiles: 0 };
  }
  if (!st.isDirectory()) return { kind: "not-a-folder", dirs: [], sessionFiles: 0 };

  const entries = safeReaddir(abs);
  const direct = entries.filter((e) => e.isFile() && e.name.endsWith(".jsonl")).length;
  if (direct > 0) return { kind: "project-folder", dirs: [abs], sessionFiles: direct };

  const dirs: string[] = [];
  let count = 0;
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const sub = path.join(abs, e.name);
    const n = safeReaddir(sub).filter((f) => f.isFile() && f.name.endsWith(".jsonl")).length;
    if (n > 0) {
      dirs.push(sub);
      count += n;
    }
  }
  return dirs.length ? { kind: "projects-root", dirs, sessionFiles: count } : { kind: "empty", dirs: [], sessionFiles: 0 };
}

function safeReaddir(dir: string): fs.Dirent[] {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}
