"use server";

// Server actions for the Settings page: session folders, preferences and rescans.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { readConfig, writeConfig, detectSource, expandHome, newId } from "@/services/config";
import { ingestAll, ingestIdle } from "@/services/ingest";
import * as forget from "@/services/forget";
import type { FormState } from "./form-state";

export async function rescan(): Promise<FormState> {
  const r = await ingestAll();
  revalidatePath("/", "layout");
  const msg = `Scanned ${r.filesSeen} files, ${r.filesRead} changed, in ${r.ms} ms.`;
  return r.errors.length ? { error: `${msg} Problems: ${r.errors.join("; ")}` } : { ok: msg };
}

export async function addSource(_prev: FormState, form: FormData): Promise<FormState> {
  const rawPath = String(form.get("path") ?? "").trim();
  const label = String(form.get("label") ?? "").trim();
  if (!rawPath) return { error: "Enter a folder path." };

  const found = detectSource(rawPath);
  if (found.kind === "missing") return { error: `Folder not found: ${expandHome(rawPath)}` };
  if (found.kind === "not-a-folder") return { error: `That path is a file, not a folder.` };
  if (found.kind === "empty") {
    return { error: `No Claude Code or Codex session logs in that folder or its subfolders.` };
  }

  const cfg = readConfig();
  const abs = expandHome(rawPath);
  if (cfg.sources.some((s) => expandHome(s.path) === abs)) return { error: "That folder is already added." };

  cfg.sources.push({ id: newId(), label: label || abs.split(/[\\/]/).filter(Boolean).slice(-2).join("/"), path: rawPath, enabled: true });
  writeConfig(cfg);
  await ingestAll();
  revalidatePath("/", "layout");
  const what =
    found.kind === "codex-sessions"
      ? "Codex's sessions folder"
      : found.kind === "projects-root"
        ? `${found.dirs.length} projects`
        : "1 project folder";
  return { ok: `Added: ${found.sessionFiles} sessions in ${what}.` };
}

export async function toggleSource(id: string) {
  const cfg = readConfig();
  const s = cfg.sources.find((x) => x.id === id);
  if (s) s.enabled = !s.enabled;
  writeConfig(cfg);
  if (s?.enabled) await ingestAll();
  revalidatePath("/", "layout");
}

/**
 * Stops scanning the folder. Sessions already indexed stay, because the index is the backup;
 * Settings then lists the folder under "Removed folders" so its sessions can be forgotten.
 */
export async function removeSource(id: string) {
  const cfg = readConfig();
  const src = cfg.sources.find((s) => s.id === id);
  if (src) forget.rememberRemovedSource(src);
  cfg.sources = cfg.sources.filter((s) => s.id !== id);
  writeConfig(cfg);
  revalidatePath("/", "layout");
}

/** Deletes every session indexed only from a removed folder. The folder's logs are not touched. */
export async function forgetSource(id: string): Promise<FormState> {
  await ingestIdle();
  let n: number;
  try {
    n = forget.forgetSource(id);
  } catch (e) {
    return { error: (e as Error).message };
  }
  revalidatePath("/", "layout");
  // The folder's row disappears, so report the result on the page rather than in the row.
  redirect(`/settings?forgot=${n}`);
}

export async function savePreferences(form: FormData) {
  const cfg = readConfig();
  cfg.redactSecrets = form.get("redactSecrets") === "on";
  const secs = Number(form.get("autoScanSeconds"));
  cfg.autoScanSeconds = Number.isFinite(secs) && secs >= 0 ? Math.round(secs) : cfg.autoScanSeconds;
  writeConfig(cfg);
  revalidatePath("/", "layout");
}
