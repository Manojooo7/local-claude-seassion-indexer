import path from "node:path";
import { connection } from "next/server";
import { CircleAlert, CircleCheck, CirclePause, Pause, Play, Trash2 } from "lucide-react";
import { readConfig, detectSource, expandHome, dataHome } from "@/lib/config";
import { stats } from "@/lib/queries";
import { ago, plural, when } from "@/lib/format";
import { toggleSource, removeSource, savePreferences } from "@/app/actions";
import { PageHeader } from "@/components/page-header";
import { AddSourceForm } from "@/components/add-source-form";
import { RescanButton } from "@/components/rescan-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";

const KIND_LABEL = {
  "projects-root": "Projects folder",
  "project-folder": "Single project",
  empty: "No sessions found",
  missing: "Folder not found",
  "not-a-folder": "Not a folder",
} as const;

export default async function SettingsPage() {
  await connection();
  const cfg = readConfig();
  const s = stats();

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 md:px-8">
      <PageHeader title="Settings" description="Everything here is stored on this computer." />

      <Card>
        <CardHeader>
          <CardTitle>Session folders</CardTitle>
          <CardDescription>
            Folders that hold Claude Code session logs: a projects folder like{" "}
            <code className="font-mono text-xs">~/.claude/projects</code>, one project inside it, or a backup from another
            computer. A session found in two folders is stored once.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {cfg.sources.length === 0 ? (
            <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">No folders yet. Add one below.</p>
          ) : (
            <ul className="divide-y rounded-md border" aria-label="Session folders">
              {cfg.sources.map((src) => {
                const d = detectSource(src.path);
                const ok = d.kind === "projects-root" || d.kind === "project-folder";
                const Status = !src.enabled ? CirclePause : ok ? CircleCheck : CircleAlert;
                return (
                  <li key={src.id} className="flex items-center gap-3 p-3" data-testid="source">
                    <Status
                      className={
                        !src.enabled
                          ? "size-4 shrink-0 text-muted-foreground"
                          : ok
                            ? "size-4 shrink-0 text-emerald-600 dark:text-emerald-500"
                            : "size-4 shrink-0 text-destructive"
                      }
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">{src.label}</div>
                      <div className="truncate font-mono text-xs text-muted-foreground" title={expandHome(src.path)}>
                        {src.path}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {src.enabled ? KIND_LABEL[d.kind] : "Paused"}
                        {ok &&
                          src.enabled &&
                          ` · ${plural(d.sessionFiles, "session file")}${d.kind === "projects-root" ? ` in ${plural(d.dirs.length, "project")}` : ""}`}
                      </div>
                    </div>
                    <form action={toggleSource.bind(null, src.id)}>
                      <Button variant="ghost" size="icon-sm" aria-label={`${src.enabled ? "Pause" : "Resume"} ${src.label}`}>
                        {src.enabled ? <Pause /> : <Play />}
                      </Button>
                    </form>
                    <form action={removeSource.bind(null, src.id)}>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="text-muted-foreground hover:text-destructive"
                        aria-label={`Remove ${src.label}`}
                      >
                        <Trash2 />
                      </Button>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
          <AddSourceForm />
        </CardContent>
        <CardFooter>
          <p className="text-xs text-muted-foreground">
            Pausing or removing a folder stops scanning it. Sessions already indexed stay searchable, because the index is
            your backup once Claude Code cleans up old logs.
          </p>
        </CardFooter>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Preferences</CardTitle>
        </CardHeader>
        {/* React resets a form after its action runs, back to the defaults it was first rendered
            with. Keying on the saved values remounts it with the new ones instead. */}
        <form action={savePreferences} key={`${cfg.redactSecrets}:${cfg.autoScanSeconds}`}>
          <CardContent className="space-y-5">
            <div className="flex items-start justify-between gap-6">
              <div className="space-y-1">
                <Label htmlFor="redactSecrets">Hide secrets</Label>
                <p className="text-sm text-muted-foreground">
                  Mask values that look like API keys, tokens and passwords when showing sessions.
                </p>
              </div>
              <Switch id="redactSecrets" name="redactSecrets" defaultChecked={cfg.redactSecrets} />
            </div>
            <Separator />
            <div className="flex items-start justify-between gap-6">
              <div className="space-y-1">
                <Label htmlFor="autoScanSeconds">Rescan every</Label>
                <p className="text-sm text-muted-foreground">Seconds between automatic scans. 0 scans only when you ask.</p>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  id="autoScanSeconds"
                  type="number"
                  name="autoScanSeconds"
                  min={0}
                  defaultValue={cfg.autoScanSeconds}
                  className="w-24 text-right tabular-nums"
                />
                <span className="text-sm text-muted-foreground">s</span>
              </div>
            </div>
          </CardContent>
          <CardFooter className="mt-6 justify-end">
            <Button type="submit" size="sm">
              Save preferences
            </Button>
          </CardFooter>
        </form>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Index</CardTitle>
          <CardDescription>
            Last scan {ago(s.lastIngest?.at)}
            {s.lastIngest && ` (${when(s.lastIngest.at)}, ${s.lastIngest.ms} ms)`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid grid-cols-3 gap-3">
            {[
              ["Projects", s.projects],
              ["Sessions", s.sessions],
              ["Message blocks", s.messages],
            ].map(([k, v]) => (
              <div key={k} className="rounded-md border p-3">
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">{Number(v).toLocaleString()}</dd>
              </div>
            ))}
          </dl>
          <dl className="grid grid-cols-[8rem_1fr] gap-y-1.5 text-sm">
            <dt className="text-muted-foreground">Data folder</dt>
            <dd className="truncate font-mono text-xs leading-5">{dataHome()}</dd>
            <dt className="text-muted-foreground">Database</dt>
            <dd className="truncate font-mono text-xs leading-5">{path.join(dataHome(), "index.db")}</dd>
          </dl>
          {s.lastIngest?.errors?.length ? (
            <ul className="space-y-1 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">
              {s.lastIngest.errors.map((e) => (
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
    </div>
  );
}
