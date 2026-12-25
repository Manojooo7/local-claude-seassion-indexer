# Claude History

A local, private browser for your Claude Code session history. It reads the
`.jsonl` session logs from one or more folders, indexes them into a SQLite file,
and gives you a project sidebar, a chat-style session view and full-text search.

Nothing leaves your machine. The server listens on `127.0.0.1` only and refuses
requests addressed to any other host name.

## Run it

```bash
npm install
npm run dev          # http://127.0.0.1:3210
# or
npm run build && npm start
```

On first start it adds `~/.claude/projects` automatically if that folder exists.
Add more folders on the **Settings** page.

You don't need to install or run a database. SQLite is a library inside the
`better-sqlite3` package, and the whole index is one file.

## Where things are stored

| File | What |
|---|---|
| `~/.claude-history/config.json` | Your folders and preferences |
| `~/.claude-history/index.db` | The index: every message, searchable |

Set `CLAUDE_HISTORY_HOME=/some/folder` to keep them somewhere else.

The index keeps every message it has read. Claude Code deletes old logs after
`cleanupPeriodDays` (30 by default), but your history stays here. To start over,
stop the app and delete `index.db`; it rebuilds from whatever logs still exist.

Nothing is removed from the index unless you ask, and the `.jsonl` logs are never
changed. To clear things out:

- **Delete a session** with the Delete button on its page. Scans skip its log from
  then on, so it does not come back while the log exists. Settings lists deleted
  sessions with a Restore button, which indexes the log again.
- **Forget a removed folder.** Removing a folder in Settings only stops scanning it.
  It then shows under *Removed folders*, where Forget deletes the sessions that were
  indexed only from that folder. Sessions also found in another folder stay. Adding
  the folder back indexes it again.

## Folders you can add

- A **projects folder** such as `~/.claude/projects`: each subfolder is a project.
- A **single project folder**, one of those subfolders on its own.
- A **backup** copied from another computer, in either layout.

A session that appears in several folders is stored once.

## Indexing

- Runs when the server starts, then every 60 seconds by default (configurable in
  Settings), and whenever you click **Rescan now**.
- It is incremental: unchanged files are skipped, and a file that grew is read
  from where the last scan stopped.
- Subagent logs (`<session>/subagents/*.jsonl`) are indexed into their session and
  shown behind **System & subagents**.
- Lines it can't parse are counted and skipped. The log format is not an official
  API, so the parser keeps what it recognises and ignores the rest.
- From the command line: `npm run ingest`.

## Search

Words match in any order. End a word with `*` for prefix matching (`migrat*`).
By default only your prompts and Claude's replies are searched; tick
**include tool output** to search commands and their results too.

## Privacy

With **Hide things that look like secrets** on (the default), API keys, tokens,
passwords, private keys and `user:password@` URLs are masked when shown. This is
pattern-based, so treat it as a safety net rather than a guarantee. The index
itself stores the logs unchanged, so keep `index.db` as private as `~/.claude`.

## UI

Built with [shadcn/ui](https://ui.shadcn.com) components (in `components/ui/`, owned
by this repo) and [Lucide](https://lucide.dev) icons. Add another component with
`npx shadcn@latest add <name>`; `components.json` holds the settings. Light, dark
or system theme is picked from the menu next to the app name.

## Tests

```bash
npm test             # unit and component tests (Vitest)
npm run test:watch   # the same, re-running on change
npm run test:e2e     # end-to-end tests in a real browser (Playwright)
npm run typecheck
```

- `tests/unit/` holds the parser, redaction, paging and formatting tests, an
  end-to-end ingest of `fixtures/`, and component tests that run in jsdom with
  Testing Library (files starting with `// @vitest-environment jsdom`).
- `e2e/` holds the Playwright tests. They build the app and start it on port 3311
  with its own data in your temp folder (`claude-history-e2e`), indexed from
  `fixtures/` plus a generated 400-turn session, so your real history is never
  touched. First time only: `npx playwright install chromium`.

They also run on every push and pull request (`.github/workflows/ci.yml`).
If Claude Code changes its log format, add a sample line to `fixtures/` and a test
in `tests/unit/` before changing the parser.

## Layout

```
app/                 pages: recent, project, session, search, settings; server actions
components/          app components; components/ui/ holds the shadcn/ui primitives
lib/config.ts        config.json, folder detection
lib/db.ts            SQLite schema (projects, sessions, messages + FTS5)
lib/parser.ts        one .jsonl line → rows
lib/ingest.ts        scanning and incremental indexing
lib/queries.ts       read queries and search
lib/redact.ts        secret masking for display
lib/turns.ts         grouping blocks into turns, and paging
tests/unit/          Vitest unit and component tests
e2e/                 Playwright end-to-end tests
proxy.ts             localhost-only guard
instrumentation.ts   startup scan and auto-rescan
fixtures/            sample logs to try it without real data
```

Try it with the sample data:

```bash
CLAUDE_HISTORY_HOME=/tmp/ch-demo npm run dev
# then add <this folder>/fixtures/projects and <this folder>/fixtures/backup in Settings
```
