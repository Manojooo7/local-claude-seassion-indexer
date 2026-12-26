"use server";

// Server actions on one session: delete or restore it in the index, and open it in a terminal.

import fs from "node:fs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ingestAll, ingestIdle } from "@/services/ingest";
import * as forget from "@/services/forget";
import { getSession, projectExists, sessionLogFiles, sessionProjectId } from "@/services/queries";
import { findAgentResumeTarget } from "@/services/resume-target";
import { openTerminal } from "@/services/terminal";
import { cannotResumeReason, projectFolder, resumeArgs } from "@/lib/resume";
import { AGENTS, agentOf } from "@/lib/agents";
import type { FormState } from "./form-state";

/** Deletes one session from the index and keeps later scans from adding it back. Its log is not touched. */
export async function deleteSession(id: string) {
  await ingestIdle();
  const projectId = sessionProjectId(id);
  forget.deleteSession(id);
  revalidatePath("/", "layout");
  redirect(projectId && projectExists(projectId) ? `/p/${projectId}?deleted=1` : "/?deleted=1");
}

/** Lets scans index a deleted session again, and scans now so it shows up if its log still exists. */
export async function restoreSession(id: string) {
  forget.restoreSession(id);
  await ingestAll();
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
