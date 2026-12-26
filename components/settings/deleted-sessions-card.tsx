import type { SettingsView } from "@/hooks/settings/settings-view";
import { RestoreSessionButton } from "@/components/settings/restore-session-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** Sessions deleted from the index, each with a Restore button. */
export function DeletedSessionsCard({ deleted }: { deleted: SettingsView["deleted"] }) {
  if (!deleted.length) return null;
  return (
    <Card id="deleted">
      <CardHeader>
        <CardTitle>Deleted sessions</CardTitle>
        <CardDescription>
          Sessions you deleted from the index. Scans skip their logs so they do not come back. Restore one to index it again
          from its log, if the log still exists.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y rounded-md border" aria-label="Deleted sessions">
          {deleted.map((d) => (
            <li key={d.id} className="flex items-center gap-3 p-3" data-testid="deleted-session">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{d.title}</div>
                <div className="text-xs text-muted-foreground">
                  {d.project_name} · deleted {d.deletedAgo}
                </div>
              </div>
              <RestoreSessionButton sessionId={d.id} title={d.title} />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
