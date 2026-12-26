"use client";

import { Pause, Play, Trash2 } from "lucide-react";
import { useFolderActions } from "@/hooks/settings/use-folder-actions";
import { Button } from "@/components/ui/button";

/** Pause or resume, and remove, one session folder. */
export function FolderActions({ id, label, enabled }: { id: string; label: string; enabled: boolean }) {
  const { toggle, remove } = useFolderActions(id);
  return (
    <>
      <form action={toggle}>
        <Button variant="ghost" size="icon-sm" aria-label={`${enabled ? "Pause" : "Resume"} ${label}`}>
          {enabled ? <Pause /> : <Play />}
        </Button>
      </form>
      <form action={remove}>
        <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-destructive" aria-label={`Remove ${label}`}>
          <Trash2 />
        </Button>
      </form>
    </>
  );
}
