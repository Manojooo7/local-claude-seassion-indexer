"use client";

import { Trash2 } from "lucide-react";
import type { RemovedSource } from "@/services/forget";
import { useFolderActions } from "@/hooks/settings/use-folder-actions";
import { plural } from "@/lib/format";
import { ConfirmAction } from "@/components/common/confirm-action";

/** Deletes a removed folder's sessions from the index, after asking. */
export function ForgetFolderButton({ folder }: { folder: RemovedSource }) {
  const { forget } = useFolderActions(folder.id);
  return (
    <ConfirmAction
      action={forget}
      label={`Forget ${folder.label}`}
      title={`Forget ${folder.label}?`}
      confirmLabel={`Delete ${plural(folder.sessions, "session")}`}
      className="text-muted-foreground hover:text-destructive"
      description={
        <>
          <p>
            This deletes {plural(folder.sessions, "session")} from the index, including their search results. The log files in{" "}
            <span className="font-mono text-xs break-all">{folder.path}</span> are not touched.
          </p>
          {folder.shared > 0 && (
            <p>
              {plural(folder.shared, "session")} also found in another folder you scan {folder.shared === 1 ? "stays" : "stay"}.
            </p>
          )}
          <p>If you add this folder again later, its sessions are indexed again.</p>
        </>
      }
    >
      <Trash2 />
      Forget
    </ConfirmAction>
  );
}
