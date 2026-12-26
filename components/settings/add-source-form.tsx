"use client";

import { FolderPlus, LoaderCircle } from "lucide-react";
import { useAddFolder } from "@/hooks/settings/use-add-folder";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function AddSourceForm() {
  const { state, action, pending } = useAddFolder();
  return (
    <form action={action} className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-[1fr_12rem_auto]">
        <Input
          name="path"
          required
          placeholder="~/.claude/projects or ~/.codex/sessions"
          className="font-mono text-sm"
          aria-label="Folder path"
          aria-invalid={state.error ? true : undefined}
        />
        <Input name="label" placeholder="Label (optional)" aria-label="Label" />
        <Button disabled={pending}>
          {pending ? <LoaderCircle className="animate-spin" /> : <FolderPlus />}
          Add folder
        </Button>
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p role="status" className="text-sm text-muted-foreground">
          {state.ok}
        </p>
      )}
    </form>
  );
}
