import { useState, useTransition } from "react";
import { addTags, removeTag, saveNote } from "@/services/actions/marks";
import type { FormState } from "@/services/actions/form-state";

/**
 * Tags and the private note of one session: the tag being typed, the note being edited, and
 * saving either. `suggestions` are tags from other sessions that this one doesn't have yet.
 */
export function useSessionNotes(sessionId: string, { tags, note, knownTags }: { tags: string[]; note: string; knownTags: string[] }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [tagText, setTagText] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note);

  const run = (save: () => Promise<FormState>, after?: () => void) =>
    start(async () => {
      setError("");
      const r = await save();
      if (r.error) setError(r.error);
      else after?.();
    });

  const addTag = () => {
    if (tagText.trim()) run(() => addTags(sessionId, tagText), () => setTagText(""));
  };
  const dropTag = (tag: string) => run(() => removeTag(sessionId, tag));

  const startEditing = () => {
    setDraft(note);
    setEditing(true);
  };
  const cancelEditing = () => {
    setDraft(note);
    setEditing(false);
    setError("");
  };
  const submitNote = () => run(() => saveNote(sessionId, draft), () => setEditing(false));

  return {
    pending,
    error,
    suggestions: knownTags.filter((t) => !tags.includes(t)),
    tagText,
    setTagText,
    addTag,
    removeTag: dropTag,
    editing,
    draft,
    setDraft,
    startEditing,
    cancelEditing,
    saveNote: submitNote,
  };
}
