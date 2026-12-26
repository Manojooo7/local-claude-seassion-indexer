"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { readConfig, writeConfig, detectSource, expandHome, newId } from "@/lib/config";
import { ingestAll, ingestIdle } from "@/lib/ingest";
import * as forget from "@/lib/forget";
import * as marks from "@/lib/marks";
import fs from "node:fs";
import { db } from "@/lib/db";
import { getSession, sessionLogFiles } from "@/lib/queries";
import { cannotResumeReason, findAgentResumeTarget, projectFolder, resumeArgs } from "@/lib/resume";
import { AGENTS, agentOf } from "@/lib/agents";
import { openTerminal } from "@/lib/terminal";

export type FormState = { ok?: string; error?: string };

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

/** Deletes one session from the index and keeps later scans from adding it back. Its log is not touched. */
export async function deleteSession(id: string) {
  await ingestIdle();
  const projectId = (db().prepare("SELECT project_id FROM sessions WHERE id = ?").get(id) as { project_id: string } | undefined)
    ?.project_id;
  forget.deleteSession(id);
  revalidatePath("/", "layout");
  const projectLeft = projectId && db().prepare("SELECT 1 FROM projects WHERE id = ?").get(projectId);
  redirect(projectLeft ? `/p/${projectId}?deleted=1` : "/?deleted=1");
}

/** Lets scans index a deleted session again, and scans now so it shows up if its log still exists. */
export async function restoreSession(id: string) {
  forget.restoreSession(id);
  await ingestAll();
  revalidatePath("/", "layout");
}

export async function savePreferences(form: FormData) {
  const cfg = readConfig();
  cfg.redactSecrets = form.get("redactSecrets") === "on";
  const secs = Number(form.get("autoScanSeconds"));
  cfg.autoScanSeconds = Number.isFinite(secs) && secs >= 0 ? Math.round(secs) : cfg.autoScanSeconds;
  writeConfig(cfg);
  revalidatePath("/", "layout");
}

/**
 * Opens a terminal in the session's project folder and resumes it there, or with `fork`,
 * continues it as a copy. Only the session ID comes from the page; the command is fixed.
 */
export async function openInTerminal(id: string, fork: boolean): Promise<FormState> {
  const session = getSession(String(id));
  if (!session) return { error: "That session is not in the index." };
  const target = findAgentResumeTarget(session.agent, session.id, sessionLogFiles(session.id));
  if (!target) return { error: `${cannotResumeReason(session.agent)} Use a handoff note instead.` };
  const cwd = projectFolder(session.project_cwd);
  if (!fs.statSync(cwd, { throwIfNoEntry: false })?.isDirectory()) {
    return { error: `The project folder ${cwd} no longer exists.` };
  }
  try {
    await openTerminal(cwd, resumeArgs(session.id, target, fork === true, session.agent), process.platform, AGENTS[agentOf(session.agent)].bin);
  } catch (e) {
    return { error: (e as Error).message };
  }
  return { ok: fork ? "Opened a terminal with a copy of this session." : "Opened a terminal to resume this session." };
}

// Stars, tags and notes. Each checks that the session is in the index, so a stale page can't
// leave marks for a session that isn't there.
function indexed(id: string): boolean {
  return !!getSession(String(id));
}

export async function setStar(id: string, starred: boolean): Promise<FormState> {
  if (!indexed(id)) return { error: "That session is not in the index." };
  marks.setStarred(id, starred === true);
  revalidatePath("/", "layout");
  return { ok: starred ? "Starred." : "Star removed." };
}

export async function addTags(id: string, raw: string): Promise<FormState> {
  if (!indexed(id)) return { error: "That session is not in the index." };
  try {
    marks.addTags(id, String(raw ?? ""));
  } catch (e) {
    return { error: (e as Error).message };
  }
  revalidatePath("/", "layout");
  return { ok: "Tag added." };
}

export async function removeTag(id: string, tag: string): Promise<FormState> {
  if (!indexed(id)) return { error: "That session is not in the index." };
  marks.removeTag(id, String(tag));
  revalidatePath("/", "layout");
  return { ok: "Tag removed." };
}

export async function saveNote(id: string, note: string): Promise<FormState> {
  if (!indexed(id)) return { error: "That session is not in the index." };
  try {
    marks.setNote(id, String(note ?? ""));
  } catch (e) {
    return { error: (e as Error).message };
  }
  revalidatePath("/", "layout");
  return { ok: "Note saved." };
}
