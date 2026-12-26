import { CircleAlert } from "lucide-react";
import type { SettingsView } from "@/hooks/settings/settings-view";
import { RescanButton } from "@/components/settings/rescan-button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

/** What is in the index, where it is kept, and a button to scan now. */
export function IndexCard({ index }: { index: SettingsView["index"] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Index</CardTitle>
        <CardDescription>{index.lastScan}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid grid-cols-3 gap-3">
          {index.counts.map(([k, v]) => (
            <div key={k} className="rounded-md border p-3">
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">{Number(v).toLocaleString()}</dd>
            </div>
          ))}
        </dl>
        <dl className="grid grid-cols-[8rem_1fr] gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">Data folder</dt>
          <dd className="truncate font-mono text-xs leading-5">{index.dataFolder}</dd>
          <dt className="text-muted-foreground">Database</dt>
          <dd className="truncate font-mono text-xs leading-5">{index.database}</dd>
        </dl>
        {index.errors.length ? (
          <ul className="space-y-1 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">
            {index.errors.map((e) => (
              <li key={e} className="flex items-start gap-2">
                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                {e}
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
      <CardFooter>
        <RescanButton />
      </CardFooter>
    </Card>
  );
}
