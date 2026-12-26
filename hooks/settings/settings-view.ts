import "server-only";
import path from "node:path";
import { readConfig, detectSource, expandHome, dataHome } from "@/services/config";
import { stats } from "@/services/queries";
import { deletedSessions, removedSources } from "@/services/forget";
import { mcpAddCommand } from "@/lib/mcp-setup";
import { ago, plural, when } from "@/lib/format";

const KIND_LABEL = {
  "projects-root": "Projects folder",
  "project-folder": "Single project",
  "codex-sessions": "Codex sessions",
  empty: "No sessions found",
  missing: "Folder not found",
  "not-a-folder": "Not a folder",
} as const;

export type FolderStatus = "paused" | "ok" | "problem";
export type FolderRow = { id: string; label: string; path: string; fullPath: string; enabled: boolean; status: FolderStatus; detail: string };

/** A session folder from the config, with what is in it now. */
function folderRow(src: { id: string; label: string; path: string; enabled: boolean }): FolderRow {
  const d = detectSource(src.path);
  const ok = d.kind === "projects-root" || d.kind === "project-folder" || d.kind === "codex-sessions";
  const counts =
    ok && src.enabled
      ? ` · ${plural(d.sessionFiles, "session file")}${d.kind === "projects-root" ? ` in ${plural(d.dirs.length, "project")}` : ""}`
      : "";
  return {
    id: src.id,
    label: src.label,
    path: src.path,
    fullPath: expandHome(src.path),
    enabled: src.enabled,
    status: !src.enabled ? "paused" : ok ? "ok" : "problem",
    detail: (src.enabled ? KIND_LABEL[d.kind] : "Paused") + counts,
  };
}

/** Everything on the Settings page. `forgot` is the count a Forget just reported, if any. */
export function getSettingsView({ forgot }: { forgot?: string }) {
  const cfg = readConfig();
  const s = stats();
  const home = dataHome();
  return {
    forgotCount: forgot !== undefined ? Number(forgot) || 0 : null,
    folders: cfg.sources.map(folderRow),
    removed: removedSources(),
    deleted: deletedSessions().map((d) => ({ ...d, title: d.title || "Untitled session", deletedAgo: ago(d.deleted_at) })),
    preferences: { redactSecrets: cfg.redactSecrets, autoScanSeconds: cfg.autoScanSeconds },
    mcpCommands: (
      [
        ["claude", "Claude Code"],
        ["codex", "Codex"],
      ] as const
    ).map(([tool, label]) => ({ tool, label, command: mcpAddCommand(tool, process.cwd()) })),
    index: {
      lastScan: `Last scan ${ago(s.lastIngest?.at)}${s.lastIngest ? ` (${when(s.lastIngest.at)}, ${s.lastIngest.ms} ms)` : ""}`,
      counts: [
        ["Projects", s.projects],
        ["Sessions", s.sessions],
        ["Message blocks", s.messages],
      ] as const,
      dataFolder: home,
      database: path.join(home, "index.db"),
      errors: s.lastIngest?.errors ?? [],
    },
  };
}

export type SettingsView = ReturnType<typeof getSettingsView>;
