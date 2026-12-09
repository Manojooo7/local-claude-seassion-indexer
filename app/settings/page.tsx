import path from "node:path";
import { connection } from "next/server";
import { readConfig, detectSource, expandHome, dataHome } from "@/lib/config";
import { stats } from "@/lib/queries";
import { toggleSource, removeSource, savePreferences } from "@/app/actions";
import { AddSourceForm, RescanButton } from "@/components/client";
import { when } from "@/components/ui";

const KIND_LABEL = {
  "projects-root": "projects folder",
  "project-folder": "single project",
  empty: "no sessions found",
  missing: "folder not found",
  "not-a-folder": "not a folder",
} as const;

export default async function SettingsPage() {
  await connection();
  const cfg = readConfig();
  const s = stats();

  return (
    <div className="mx-auto max-w-3xl p-8 space-y-10">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Session folders</h2>
          <p className="text-sm muted">
            Add any folder that holds Claude Code session logs: a projects folder like <code>~/.claude/projects</code>, one
            project&apos;s folder inside it, or a backup copied from another computer. The same session found in two folders is
            stored once.
          </p>
        </div>

        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {cfg.sources.length === 0 && <li className="p-4 text-sm muted">No folders yet. Add one below.</li>}
          {cfg.sources.map((src) => {
            const d = detectSource(src.path);
            const ok = d.kind === "projects-root" || d.kind === "project-folder";
            return (
              <li key={src.id} className="flex items-center gap-3 p-4">
                <span className={`h-2 w-2 shrink-0 rounded-full ${!src.enabled ? "bg-zinc-400" : ok ? "bg-emerald-500" : "bg-red-500"}`} />
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{src.label}</div>
                  <div className="truncate font-mono text-xs muted" title={expandHome(src.path)}>
                    {src.path}
                  </div>
                  <div className="text-xs muted">
                    {src.enabled ? KIND_LABEL[d.kind] : "paused"}
                    {ok && src.enabled && ` · ${d.sessionFiles} session files${d.kind === "projects-root" ? ` in ${d.dirs.length} projects` : ""}`}
                  </div>
                </div>
                <form action={toggleSource.bind(null, src.id)}>
                  <button className="btn-ghost">{src.enabled ? "Pause" : "Resume"}</button>
                </form>
                <form action={removeSource.bind(null, src.id)}>
                  <button className="btn-ghost text-red-600 dark:text-red-400">Remove</button>
                </form>
              </li>
            );
          })}
        </ul>
        <AddSourceForm />
        <p className="text-xs muted">
          Removing or pausing a folder stops scanning it. Sessions already indexed stay searchable, because the index is your
          backup once Claude Code cleans up old logs.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Preferences</h2>
        <form action={savePreferences} className="space-y-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="redactSecrets" defaultChecked={cfg.redactSecrets} />
            Hide things that look like secrets (API keys, tokens, passwords) when showing sessions
          </label>
          <label className="flex items-center gap-2 text-sm">
            Rescan automatically every
            <input
              type="number"
              name="autoScanSeconds"
              min={0}
              defaultValue={cfg.autoScanSeconds}
              className="input w-24"
            />
            seconds (0 = only when I click Rescan)
          </label>
          <button className="btn">Save preferences</button>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Index</h2>
        <dl className="grid grid-cols-[10rem_1fr] gap-y-1 text-sm">
          <dt className="muted">Projects</dt>
          <dd>{s.projects}</dd>
          <dt className="muted">Sessions</dt>
          <dd>{s.sessions}</dd>
          <dt className="muted">Message blocks</dt>
          <dd>{s.messages}</dd>
          <dt className="muted">Last scan</dt>
          <dd>{s.lastIngest ? `${when(s.lastIngest.at)} (${s.lastIngest.ms} ms)` : "never"}</dd>
          <dt className="muted">Data folder</dt>
          <dd className="font-mono text-xs">{dataHome()}</dd>
          <dt className="muted">Database file</dt>
          <dd className="font-mono text-xs">{path.join(dataHome(), "index.db")}</dd>
        </dl>
        {s.lastIngest?.errors?.length ? (
          <ul className="text-xs text-red-600 dark:text-red-400">
            {s.lastIngest.errors.map((e) => (
              <li key={e}>⚠ {e}</li>
            ))}
          </ul>
        ) : null}
        <div className="w-48">
          <RescanButton />
        </div>
      </section>
    </div>
  );
}
