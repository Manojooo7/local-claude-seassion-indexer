import path from "node:path";
import { connection } from "next/server";
import { CircleAlert, CircleCheck, CirclePause, FolderX, Pause, Play, RotateCcw, Trash2 } from "lucide-react";
import { readConfig, detectSource, expandHome, dataHome } from "@/lib/config";
import { stats } from "@/lib/queries";
import { ago, plural, when } from "@/lib/format";
import { toggleSource, removeSource, savePreferences, forgetSource, restoreSession } from "@/app/actions";
import { deletedSessions, removedSources } from "@/lib/forget";
import { ConfirmAction } from "@/components/confirm-action";
import { PageHeader } from "@/components/page-header";
import { AddSourceForm } from "@/components/add-source-form";
import { RescanButton } from "@/components/rescan-button";
import { CopyButton } from "@/components/copy-button";
import { mcpAddCommand } from "@/lib/mcp-setup";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";

const KIND_LABEL = {
  "projects-root": "Projects folder",
  "project-folder": "Single project",
  "codex-sessions": "Codex sessions",
  empty: "No sessions found",
  missing: "Folder not found",
  "not-a-folder": "Not a folder",
} as const;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ forgot?: string }> }) {
  await connection();
  const { forgot } = await searchParams;
  const cfg = readConfig();
  const s = stats();
  const removed = removedSources();
  const deleted = deletedSessions();

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 md:px-8">
      <PageHeader title="Settings" description="Everything here is stored on this computer." />
      {forgot !== undefined && (
        <p role="status" className="flex items-center gap-2 rounded-md border bg-muted/40 p-3 text-sm">
          <CircleCheck className="size-4 shrink-0 text-emerald-600 dark:text-emerald-500" aria-hidden />
          Deleted {plural(Number(forgot) || 0, "session")} from the index. The folder&apos;s log files were not touched.
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Session folders</CardTitle>
          <CardDescription>
            Folders that hold session logs: Claude Code&apos;s projects folder{" "}
            <code className="font-mono text-xs">~/.claude/projects</code> or one project inside it, Codex&apos;s{" "}
            <code className="font-mono text-xs">~/.codex/sessions</code>, or a backup of either from another computer. The
            app tells which tool wrote a folder&apos;s logs. A session found in two folders is stored once.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {cfg.sources.length === 0 ? (
            <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">No folders yet. Add one below.</p>
          ) : (
            <ul className="divide-y rounded-md border" aria-label="Session folders">
              {cfg.sources.map((src) => {
                const d = detectSource(src.path);
                const ok = d.kind === "projects-root" || d.kind === "project-folder" || d.kind === "codex-sessions";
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
            your backup once Claude Code or Codex cleans up old logs. To clear a removed folder&apos;s sessions, use Forget under
            Removed folders.
          </p>
        </CardFooter>
      </Card>

      {removed.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Removed folders</CardTitle>
            <CardDescription>
              These folders are no longer scanned, but their sessions are still in the index. Forget a folder to delete
              them. The log files in the folder are not touched.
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
                  <ConfirmAction
                    action={forgetSource.bind(null, r.id)}
                    label={`Forget ${r.label}`}
                    title={`Forget ${r.label}?`}
                    confirmLabel={`Delete ${plural(r.sessions, "session")}`}
                    className="text-muted-foreground hover:text-destructive"
                    description={
                      <>
                        <p>
                          This deletes {plural(r.sessions, "session")} from the index, including their search results.
                          The log files in <span className="font-mono text-xs break-all">{r.path}</span> are not touched.
                        </p>
                        {r.shared > 0 && (
                          <p>
                            {plural(r.shared, "session")} also found in another folder you scan{" "}
                            {r.shared === 1 ? "stays" : "stay"}.
                          </p>
                        )}
                        <p>If you add this folder again later, its sessions are indexed again.</p>
                      </>
                    }
                  >
                    <Trash2 />
                    Forget
                  </ConfirmAction>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {deleted.length > 0 && (
        <Card id="deleted">
          <CardHeader>
            <CardTitle>Deleted sessions</CardTitle>
            <CardDescription>
              Sessions you deleted from the index. Scans skip their logs so they do not come back. Restore one to index it
              again from its log, if the log still exists.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y rounded-md border" aria-label="Deleted sessions">
              {deleted.map((d) => (
                <li key={d.id} className="flex items-center gap-3 p-3" data-testid="deleted-session">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{d.title || "Untitled session"}</div>
                    <div className="text-xs text-muted-foreground">
                      {d.project_name} · deleted {ago(d.deleted_at)}
                    </div>
                  </div>
                  <form action={restoreSession.bind(null, d.id)}>
                    <Button variant="outline" size="sm" aria-label={`Restore ${d.title || "Untitled session"}`}>
                      <RotateCcw />
                      Restore
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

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

      <Card id="mcp">
        <CardHeader>
          <CardTitle>Let Claude search your history</CardTitle>
          <CardDescription>
            Add Sessiondex to Claude Code as a local MCP server, and Claude can look up earlier sessions while it works: how a
            bug was fixed, why a choice was made, a command that worked. It reads this index and never changes it. Secrets are
            always masked in what it returns, but whatever Claude reads becomes part of that conversation.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {(
            [
              ["claude", "Claude Code"],
              ["codex", "Codex"],
            ] as const
          ).map(([tool, label]) => {
            const cmd = mcpAddCommand(tool, process.cwd());
            return (
              <div key={tool} className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium">{label}</p>
                  <CopyButton text={cmd} label="Copy command" />
                </div>
                <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 font-mono text-xs leading-5" data-testid={`mcp-${tool}`}>
                  {cmd}
                </pre>
              </div>
            );
          })}
          <p className="text-sm text-muted-foreground">
            Run the command once in a terminal, then start a new session. Results are as fresh as the last scan, so keep
            Sessiondex running or rescan now and then. To remove it: <code className="font-mono text-xs">claude mcp remove sessiondex</code>.
          </p>
        </CardContent>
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
