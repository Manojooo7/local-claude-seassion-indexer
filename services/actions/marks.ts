"use server";

// Server actions for stars, tags and notes. Each checks that the session is in the index, so a
// stale page can't leave marks for a session that isn't there.

import { revalidatePath } from "next/cache";
import * as marks from "@/services/marks";
import { getSession } from "@/services/queries";
import type { FormState } from "./form-state";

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
