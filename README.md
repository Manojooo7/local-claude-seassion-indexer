# Sessiondex

A local, private browser and search for your Claude Code and Codex session history.

Claude Code saves every session as a `.jsonl` log under `~/.claude/projects`, and
deletes logs older than 30 days by default. The Codex CLI saves its sessions under
`~/.codex/sessions`. Sessiondex reads those logs, keeps
its own searchable copy in one SQLite file on your machine, and lets you browse
them by project, read a session as a conversation, and search everything you and
Claude ever wrote.

**Nothing leaves your device.** No account, no cloud, no analytics. The app listens
on `127.0.0.1` only, never changes your logs, and its pages are not allowed to load
anything from the internet. [How that is enforced and tested →](docs/privacy.md)

![A session in Sessiondex](docs/images/session.png)

## What it does

- **Browse** sessions by project, newest first, with titles, git branch, length and duration.
- **Read** a session as a conversation. Tool calls are collapsed to one line
  (`Bash · Run webhook tests`) and open with a click. Thinking, system messages and
  subagent work are hidden until you turn them on. Long sessions are split into pages.
- **Search** everything with SQLite full-text search. Results highlight the words
  you searched for and link to the exact message. Tool commands and output can be
  searched too. Filter by tool used, file changed, time, star or tag.
- **Keep** your history. The index holds on to every message it has read, so a session
  is still there after Claude Code deletes its log.
- **Combine** several folders: `~/.claude/projects`, a single project,
  `~/.codex/sessions`, or a backup copied from another computer. A session that
  appears twice is stored once. Codex sessions carry a small *Codex* badge, and
  search can keep one tool's sessions.
- **Mask secrets** on screen. API keys, tokens and passwords that look like secrets
  are shown as `•••`.
- **Continue** a session: resume it in a new terminal with one click, continue it as a
  copy that leaves the original alone, or start fresh from a handoff note, which
  works even after Claude Code has deleted the log.
- **Star, tag and note** sessions, then find them again under Starred or by tag.
- **Files**: see every session that read or changed a file, and the files each session
  touched.
- **Export** a session to a Markdown file to share or keep, with secrets always masked.
- **Let Claude search your history**: add Sessiondex to Claude Code (or Codex) as a
  local MCP server, and Claude can look up earlier sessions while it works. See
  [the guide](docs/guide.md#let-claude-search-your-history).
- **Stats**: sessions per day, the tools Claude used most, and token usage (input,
  output and prompt cache) per day and per model, for any time range or project.
  After updating, the first scan reads every log once more to pick up token usage.
- Light, dark or system theme. Works at phone width.

| Search | Settings (dark) |
|---|---|
| ![Search results with highlighted matches](docs/images/search.png) | ![Settings with three folders](docs/images/settings.png) |
| **Recent sessions** | **Subagents and system messages (dark)** |
| ![Home page listing recent sessions](docs/images/home.png) | ![A session with system messages shown](docs/images/session-dark.png) |

<sub>Screenshots use the made-up sample logs in `fixtures/`.</sub>

## What it does not do

- **It doesn't send anything anywhere.** No telemetry, no update checks while
  running, no crash reports, no fonts or scripts from a CDN.
- **It doesn't change or delete your logs.** It opens them read-only. Its own data is
  in `~/.sessiondex/` and nowhere else.
- **It isn't a server for other people.** It answers only requests addressed to
  `localhost`. Don't put it behind a public proxy: it has no login.
- **It doesn't talk to Claude.** It doesn't call any AI API and doesn't need an API key.
  When you click **Continue**, it opens a terminal that runs `claude --resume`, and
  Claude Code takes it from there. If you add its MCP server, Claude Code starts it and
  asks it questions; what it answers becomes part of that Claude conversation.
- **It doesn't clean your logs.** Secret masking changes only what is shown on screen;
  the index keeps the text exactly as Claude Code wrote it. Treat `index.db` as
  private as `~/.claude` itself.
- **It isn't official.** It's a community project, not made by or affiliated with
  Anthropic. Claude Code's log format isn't a public API, so a Claude Code update can
  change it; the parser keeps what it recognises and skips the rest.

## Quick start

You need [Node.js](https://nodejs.org) 20.9 or newer. Nothing else: SQLite runs
inside the app, so there's no database to install or start.

```bash
git clone https://github.com/Manojooo7/local-claude-seassion-indexer.git sessiondex
cd sessiondex
npm install
npm run build
npm start            # open http://127.0.0.1:3210
```

On first start it finds `~/.claude/projects` and `~/.codex/sessions` (or
`$CODEX_HOME/sessions`) by itself and indexes them. If you start using Codex later,
its folder is added the first time it exists. To add other folders, open **Settings**. The [user guide](docs/guide.md) covers everything else:
folders, search tips, backups, moving to a new computer and troubleshooting.
You don't need to install or run a database. SQLite is a library inside the
`better-sqlite3` package, and the whole index is one file.

## Where things are stored

| File | What |
|---|---|
| `~/.sessiondex/config.json` | Your folders and preferences |
| `~/.sessiondex/index.db` | The index: every message, searchable |

Set `SESSIONDEX_HOME=/some/folder` to keep them somewhere else.

**Coming from Claude History?** That was this app's old name. On first start,
Sessiondex moves `~/.claude-history` to `~/.sessiondex` with everything in it,
including sessions whose original logs are gone. `CLAUDE_HISTORY_HOME` still works.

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
- **Codex's sessions folder**, `~/.codex/sessions` (or `~/.codex`, or one day's
  folder inside it). Its logs are named `rollout-<time>-<session id>.jsonl`.
- A **backup** copied from another computer, in any of these layouts.

The app tells from the file names which tool wrote a folder's logs. Codex
sessions resume with `codex resume <id>` and continue as a copy with
`codex fork <id>`; Codex finds them by ID, so that works only for logs still in
its own sessions folder. A handoff note works for any session.

A session that appears in several folders is stored once.

## Indexing

Want to look around without your own history first? Point it at the sample logs:

```bash
SESSIONDEX_HOME=/tmp/sessiondex-demo npm start
# then in Settings add <this folder>/fixtures/projects
```

## Documentation

| | |
|---|---|
| [User guide](docs/guide.md) | Install, add folders, search, settings, backups, troubleshooting |
| [Privacy](docs/privacy.md) | What it reads, what it writes, what it never sends, and how to check |
| [Architecture](docs/architecture.md) | How it works inside: indexing, the database, rendering, security |
| [Contributing](CONTRIBUTING.md) | Set up, run the tests, send a change |
| [Security](SECURITY.md) | How to report a vulnerability |

## Built with

[Next.js](https://nextjs.org) (App Router, server components),
[SQLite](https://sqlite.org) with FTS5 through
[better-sqlite3](https://github.com/WiseLibs/better-sqlite3),
[shadcn/ui](https://ui.shadcn.com), [Tailwind CSS](https://tailwindcss.com) and
[Lucide](https://lucide.dev) icons. Tested with [Vitest](https://vitest.dev) and
[Playwright](https://playwright.dev).

## License

[MIT](LICENSE). You can use, copy, change and share it, including in commercial
work, as long as you keep the copyright notice. It comes with no warranty.

Claude and Claude Code are trademarks of Anthropic, PBC. This project isn't
affiliated with or endorsed by Anthropic.
