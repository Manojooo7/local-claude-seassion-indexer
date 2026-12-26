import { FolderX } from "lucide-react";
import type { RemovedSource } from "@/services/forget";
import { plural } from "@/lib/format";
import { ForgetFolderButton } from "@/components/settings/forget-folder-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** Folders no longer scanned whose sessions are still in the index. */
export function RemovedFoldersCard({ removed }: { removed: RemovedSource[] }) {
  if (!removed.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Removed folders</CardTitle>
        <CardDescription>
          These folders are no longer scanned, but their sessions are still in the index. Forget a folder to delete them. The
          log files in the folder are not touched.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y rounded-md border" aria-label="Removed folders">
          {removed.map((r) => (
            <li key={r.id} className="flex items-center gap-3 p-3" data-testid="removed-source">
              <FolderX className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{r.label}</div>
                <div className="truncate font-mono text-xs text-muted-foreground" title={r.path}>
                  {r.path}
                </div>
                <div className="text-xs text-muted-foreground">
                  {plural(r.sessions, "session")} only from this folder
                  {r.shared > 0 && ` · ${plural(r.shared, "session")} also in another folder`}
                </div>
              </div>
              <ForgetFolderButton folder={r} />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
