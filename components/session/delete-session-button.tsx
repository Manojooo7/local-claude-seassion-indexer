"use client";

import { Trash2 } from "lucide-react";
import { useDeleteSession } from "@/hooks/session/use-delete-session";
import { ConfirmAction } from "@/components/common/confirm-action";

/** Deletes the session from the index after asking. The log itself is never touched. */
export function DeleteSessionButton({ sessionId, agentLabel }: { sessionId: string; agentLabel: string }) {
  const remove = useDeleteSession(sessionId);
  return (
    <ConfirmAction
      action={remove}
      title="Delete this session from the index?"
      confirmLabel="Delete session"
      className="text-muted-foreground hover:text-destructive"
      description={
        <>
          <p>
            Its messages and subagent messages are removed from search and from this app. The original .jsonl log is not
            touched, and {agentLabel} can still resume it.
          </p>
          <p>Scans will not add it back while the log exists. You can restore it under Settings → Deleted sessions.</p>
        </>
      }
    >
      <Trash2 />
      Delete
    </ConfirmAction>
  );
}
