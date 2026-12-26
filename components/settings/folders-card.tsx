import { CircleAlert, CircleCheck, CirclePause } from "lucide-react";
import type { FolderRow, FolderStatus } from "@/hooks/settings/settings-view";
import { AddSourceForm } from "@/components/settings/add-source-form";
import { FolderActions } from "@/components/settings/folder-actions";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

const STATUS_ICON = { paused: CirclePause, ok: CircleCheck, problem: CircleAlert } as const;
const STATUS_CLASS: Record<FolderStatus, string> = {
  paused: "size-4 shrink-0 text-muted-foreground",
  ok: "size-4 shrink-0 text-emerald-600 dark:text-emerald-500",
  problem: "size-4 shrink-0 text-destructive",
};

/** The folders that are scanned, and a form to add one. */
export function FoldersCard({ folders }: { folders: FolderRow[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Session folders</CardTitle>
        <CardDescription>
          Folders that hold session logs: Claude Code&apos;s projects folder{" "}
          <code className="font-mono text-xs">~/.claude/projects</code> or one project inside it, Codex&apos;s{" "}
          <code className="font-mono text-xs">~/.codex/sessions</code>, or a backup of either from another computer. The app
          tells which tool wrote a folder&apos;s logs. A session found in two folders is stored once.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {folders.length === 0 ? (
          <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">No folders yet. Add one below.</p>
        ) : (
          <ul className="divide-y rounded-md border" aria-label="Session folders">
            {folders.map((f) => {
              const Status = STATUS_ICON[f.status];
              return (
                <li key={f.id} className="flex items-center gap-3 p-3" data-testid="source">
                  <Status className={STATUS_CLASS[f.status]} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{f.label}</div>
                    <div className="truncate font-mono text-xs text-muted-foreground" title={f.fullPath}>
                      {f.path}
                    </div>
                    <div className="text-xs text-muted-foreground">{f.detail}</div>
                  </div>
                  <FolderActions id={f.id} label={f.label} enabled={f.enabled} />
                </li>
              );
            })}
          </ul>
        )}
        <AddSourceForm />
      </CardContent>
      <CardFooter>
        <p className="text-xs text-muted-foreground">
          Pausing or removing a folder stops scanning it. Sessions already indexed stay searchable, because the index is your
          backup once Claude Code or Codex cleans up old logs. To clear a removed folder&apos;s sessions, use Forget under
          Removed folders.
        </p>
      </CardFooter>
    </Card>
  );
}
