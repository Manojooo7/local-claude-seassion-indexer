"use client";

import { RotateCcw } from "lucide-react";
import { useRestoreSession } from "@/hooks/settings/use-restore-session";
import { Button } from "@/components/ui/button";

export function RestoreSessionButton({ sessionId, title }: { sessionId: string; title: string }) {
  const restore = useRestoreSession(sessionId);
  return (
    <form action={restore}>
      <Button variant="outline" size="sm" aria-label={`Restore ${title}`}>
        <RotateCcw />
        Restore
      </Button>
    </form>
  );
}
