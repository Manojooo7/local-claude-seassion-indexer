"use client";

import { useActionState, useState } from "react";
import { addSource, rescan, type FormState } from "@/app/actions";

export function RescanButton() {
  const [state, action, pending] = useActionState<FormState>(rescan, {});
  return (
    <form action={action} className="space-y-1">
      <button className="btn w-full" disabled={pending}>
        {pending ? "Scanning…" : "↻ Rescan now"}
      </button>
      {state.ok && <p className="text-xs text-emerald-600 dark:text-emerald-400">{state.ok}</p>}
      {state.error && <p className="text-xs text-red-600 dark:text-red-400">{state.error}</p>}
    </form>
  );
}

export function AddSourceForm() {
  const [state, action, pending] = useActionState(addSource, {});
  return (
    <form action={action} className="grid gap-2 sm:grid-cols-[1fr_12rem_auto] items-start">
      <input
        name="path"
        required
        placeholder="~/.claude/projects  or  /Volumes/backup/claude"
        className="input font-mono"
        aria-label="Folder path"
      />
      <input name="label" placeholder="Label (optional)" className="input" aria-label="Label" />
      <button className="btn" disabled={pending}>
        {pending ? "Adding…" : "Add folder"}
      </button>
      {(state.ok || state.error) && (
        <p className={`sm:col-span-3 text-sm ${state.error ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}`}>
          {state.error ?? state.ok}
        </p>
      )}
    </form>
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn-ghost"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? "Copied ✓" : label}
    </button>
  );
}
