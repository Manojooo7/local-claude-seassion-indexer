# User guide

- [Install and run](#install-and-run)
- [Folders](#folders)
- [Reading a session](#reading-a-session)
- [Search](#search)
- [Settings](#settings)
- [Your data](#your-data)
- [Updating](#updating)
- [Troubleshooting](#troubleshooting)
- [FAQ](#faq)

## Install and run

You need [Node.js](https://nodejs.org) 20.9 or newer (check with `node -v`).

```bash
git clone https://github.com/Manojooo7/local-claude-seassion-indexer.git sessiondex
cd sessiondex
npm install
npm run build
npm start
```

Open <http://127.0.0.1:3210>. Leave the terminal open while you use it; press
`Ctrl+C` to stop it. Next time, `npm start` is enough.

`npm run dev` also works and reloads as you edit the code. It's for working on the
app itself, not for everyday use: it's slower, and Next.js's development server
checks the npm registry once for a newer Next.js version (see [Privacy](privacy.md)).

**The first scan.** On first start the app looks for `~/.claude/projects` and, if
it's there, adds it and starts indexing. Pages work while it indexes; a large
history (hundreds of MB) takes a minute or two the first time. Later scans read
only what changed, so they take milliseconds.

## Folders

Open **Settings** to see your folders and add more. You can add four kinds:

| Kind | What it looks like | Example |
|---|---|---|
| Projects folder | Subfolders, each holding `.jsonl` files | `~/.claude/projects` |
| Single project | `.jsonl` files directly inside | `~/.claude/projects/-Users-me-code-api` |
| Codex sessions | `rollout-<time>-<id>.jsonl` files, in this folder or up to four levels down | `~/.codex/sessions` |
| Backup | Any of the above, copied from somewhere else | `/Volumes/USB/claude-backup` |

The app works out which kind a folder is, and which tool wrote it: Claude Code or
the Codex CLI. Both folders are added on first start when they exist, and Codex's
(`$CODEX_HOME/sessions` if you set `CODEX_HOME`) is also added later, the first
time it shows up. Once you remove it, it isn't added again.

Codex sessions look like Claude Code ones, with a *Codex* badge. What Codex adds to
your turn on its own (its environment details and `AGENTS.md` instructions) is
shown under **System & subagents**, its reasoning summaries under **Thinking**, and
its `apply_patch` edits count as file changes in the files view and the file
filter. Search's **Written with** filter keeps one tool's sessions; it shows once
you have sessions from both. If a folder has no session files, or
doesn't exist, it says so and doesn't add it. `~` means your home folder.

- **Label**: a name for the folder, so you can tell them apart in Settings.
- **Pause**: stops scanning that folder. What's already indexed stays.
- **Remove**: removes the folder from the list. What's already indexed stays,
  because the index is your backup. To clear it out, see [Your data](#your-data).

The same session in two folders (say, your live folder and a backup) is stored
once, and the messages from both are merged.

## Reading a session

Click a session on the home page, a project page or a search result.

- **The header** shows the title, project folder, git branch, start time, length
  and message count. **Continue** picks the session up again; see
  [Continuing a session](#continuing-a-session).
- **Your prompts and Claude's replies** are shown as a conversation. Claude's
  Markdown is formatted; code blocks keep their spacing.
- **Tool calls** are collapsed to one line with an icon, such as `Bash · Run tests`
  or `Edit · app/page.tsx`. Click it to see the input and the result. Failed calls
  have an **Error** badge.
- **Thinking** shows Claude's thinking blocks, when the log has them.
- **System & subagents** shows system messages, and the work of subagents (the
  Task/Agent tool) framed under the message that started them. The prompt Claude
  gave a subagent is labelled **Task from Claude**.
- **Pages**: a session with more than 150 turns is split into pages. A turn is one
  prompt of yours and everything that followed until your next prompt. Use
  **Earlier** and **Later** at the top or bottom.
- **Images in messages aren't loaded.** They show as a placeholder with the
  image's address, so viewing a session never contacts another site. Links work
  and open in a new tab.

## Continuing a session

The **Continue** menu at the top of a session offers three ways back in.

- **Resume in a terminal** opens a new terminal window in the session's project
  folder and runs `claude --resume <session id>`. You carry on in the same session.
- **Continue as a copy in a terminal** runs the same with `--fork-session`. Claude
  Code starts a new session from the old conversation and leaves the original as it
  was, so you can try another direction without losing it.
- **Copy resume command** and **Copy command to continue as a copy** copy those
  commands instead, such as `cd /Users/you/code/app && claude --resume <id>`, for a
  terminal you already have open or another computer.
- **Start fresh with a handoff note** shows a short Markdown summary of the
  session: what you asked, which files changed and Claude's last reply. Paste it
  as the first message of a new session to start with a clean context. Secrets
  are always masked in the note, even with masking turned off, because it is meant
  to leave the app.

Claude Code needs the session's original log to resume or fork it. If the log is
in Claude Code's own folder (`~/.claude/projects`, or `$CLAUDE_CONFIG_DIR/projects`)
the command uses the session ID. If it only exists in another folder you added,
such as a backup, the command passes the log's full path, which `--resume` also
accepts. If Claude Code has deleted the log, only the handoff note is offered.

For a Codex session the commands are `codex resume <session id>` and
`codex fork <session id>`. Codex looks sessions up by ID in its own folder
(`~/.codex/sessions`), so resuming works only while the log is there; a session
known only from a backup offers the handoff note.

Which terminal opens:

| System | Terminal |
|---|---|
| macOS | Your default app for `.command` files, which is Terminal unless you changed it |
| Linux | `$TERMINAL` if set, else the first found of `x-terminal-emulator`, `gnome-terminal`, `konsole`, `xfce4-terminal`, `kitty`, `alacritty`, `wezterm`, `foot` and `xterm` |
| Windows | A new Command Prompt window |

Claude Code runs in your login shell, so it finds `claude` the same way your own
terminal does. When it exits, the window stays open in the project folder.

## Exporting a session

**Export** at the top of a session downloads the whole conversation as one
Markdown file, such as `add-checkout-1a2b3c4d.md`. It starts with the project
folder, branch, times, session ID, and your tags and note, then has a heading each time the speaker
changes. Tool calls and their results are folded into `<details>` blocks, which
GitHub and most Markdown viewers show collapsed.

The file holds the same blocks the page shows: turn on **Thinking** or **System &
subagents** first to include those. Secrets are always masked in the file, even with
masking turned off, because it is meant to leave the app. Masking is pattern-based,
so read the file before you share it.

## Stars, tags and notes

Click the star next to a session's title to keep it under **Starred**. Below the
title you can add tags, such as `bug` or `idea` (type several at once, separated by
commas), and a note about the session. Tags are stored in lower case with dashes for
spaces, and a session can have up to 20.

Starred and tagged sessions show the star and tags in every list. The sidebar lists
your tags, and the filters above **Recent sessions** go to **Starred** or to one tag.

Stars, tags and notes are kept in `index.db`, never in the logs. Deleting a session
hides them, and restoring it brings them back. An export includes the tags and the
note, masked like the rest of the file.

## Search

Type in the search box on any page, or on a project page to search that project.

- **Words match in any order**: `stripe webhook` finds messages with both words.
- **Prefix**: end a word with `*`. `migrat*` matches migrate, migration, migrations.
- **Exact words only**: searching `test` doesn't match `testing`; use `test*`.
- **Case and accents don't matter.**
- Search syntax like `AND`, `OR`, `NEAR` or quotes is treated as plain words.
- **What's searched**: by default, your prompts and Claude's replies. Turn on
  **Tool output** to also search tool calls, their output and thinking. That finds
  commands, file contents and error messages.
- **Project**: limit the search to one project.
- **Filters**: open **Filters** under the search box to keep only sessions that
  - used a tool (**Tool used**, such as Bash, Edit or an MCP tool),
  - changed a file whose path contains some text (**File changed**, such as
    `src/app.ts` or just `.css`; this looks at Edit, MultiEdit, Write and
    NotebookEdit calls, not files that were only read),
  - were recent (**When**: last 24 hours, 7, 30 or 90 days, or a year; with search
    words it keeps matches from that time, without them sessions active then),
  - are starred, or have a tag.

  Filters work without search words too: leave the box empty to list every session
  that matches them, for example every session that changed `checkout.css`.

Results are ranked by relevance, up to 100. Click one to open the session at that
exact message, highlighted. If the match is inside a collapsed tool call, or in a
subagent, it opens that for you.

## Let Claude search your history

Sessiondex can also run as a local [MCP](https://modelcontextprotocol.io) server, so
Claude Code can look up your earlier sessions while it works: how a bug was fixed
last month, why a library was chosen, a command that worked. Add it once:

```bash
claude mcp add --scope user sessiondex -- npm --prefix /path/to/sessiondex run --silent mcp
```

Use the folder you cloned Sessiondex into. **Settings** shows this command with the
right folder filled in, and one for Codex (`codex mcp add …`). On Windows it starts
with `cmd /c npm`. Then start a new Claude Code session and ask, for example, "How did
we fix the Stripe webhook timeout last time?" Claude sees these tools:

| Tool | What it does |
|---|---|
| `search_history` | Full-text search, with the same filters as the search page: project, tool used, file changed, recent days, starred, tag |
| `list_sessions` | Recent sessions, with the same filters |
| `read_session` | One session: a short summary, or the whole conversation in parts |
| `list_projects` | Your project folders and how many sessions each has |
| `file_history` | The sessions that read or changed a file |

Good to know:

- **It reads the index, nothing else.** It never changes the index or your logs, and
  doesn't scan. Results are as fresh as the app's last scan, so keep Sessiondex
  running (it rescans every few minutes) or run `npm run ingest` now and then.
- **Secrets are always masked** in what it returns, whatever **Hide secrets** is set
  to, because the answers go into a Claude conversation. Masking catches common
  formats, not every secret, and everything else Claude reads (your prompts, code
  and command output) becomes part of that conversation, like anything else you
  show Claude.
- **Only Claude Code on this computer can use it.** It talks over the standard input
  and output of the process Claude Code starts; it opens no network port.
- To remove it: `claude mcp remove sessiondex`.

## Settings

| Setting | Default | What it does |
|---|---|---|
| Hide secrets | On | Masks things that look like API keys, tokens, passwords, private keys and `user:password@` in URLs, everywhere text is shown |
| Rescan every | 60 seconds | How often to look for new or changed logs. `0` turns it off; then scan with **Rescan now** |

**About Hide secrets.** It recognises common formats (Anthropic, OpenAI, GitHub,
AWS, Slack and Google keys, JWTs, PEM private keys) and `NAME=value` pairs whose
name contains SECRET, TOKEN, PASSWORD, API_KEY and similar. It's a safety net for
screen sharing, not a guarantee: a secret in an unusual format can still show. It
changes only what's displayed; the index keeps the original text.

The page also shows how many projects, sessions and message blocks are indexed,
and the result of the last scan, including any files it couldn't read.

## Your data

Everything the app saves is in one folder:

| File | What's in it |
|---|---|
| `~/.sessiondex/config.json` | Your folders and settings |
| `~/.sessiondex/index.db` | The index: every message, tool call and result it has read |
| `~/.sessiondex/index.db-wal`, `-shm` | SQLite's working files, part of the index |

On Windows, `~` is your user folder, such as `C:\Users\you`.

To keep it somewhere else, set `SESSIONDEX_HOME` before starting:

```bash
SESSIONDEX_HOME=/path/to/folder npm start
```

**Renamed from Claude History.** Earlier versions kept this folder at
`~/.claude-history`. On first start, Sessiondex renames it to `~/.sessiondex`,
so nothing is reindexed and sessions whose logs are gone stay. If both folders
exist it uses `~/.sessiondex` and leaves the old one alone. If the rename fails
(for example, an old copy of the app still has the index open on Windows), it
keeps using `~/.claude-history` and tries again next start. The old
`CLAUDE_HISTORY_HOME` setting still works; `SESSIONDEX_HOME` wins if both are set.

**The index is a copy of your logs**, including anything sensitive Claude saw:
file contents, command output, and secrets. Keep it as private as `~/.claude`.
Don't commit it to git or put it in a shared folder.

**Back up** by stopping the app and copying `~/.sessiondex`. Or keep a copy of
`~/.claude/projects` itself and add it as a folder; that works on any computer.

**Move to a new computer**: copy `~/.sessiondex` across, or add a copy of the
old `~/.claude/projects` as a folder in Settings.

**Start over**: stop the app and delete `index.db` (and its `-wal` and `-shm`
files). It rebuilds from the logs that still exist on the next start. Sessions
whose logs are gone are lost then, so keep a copy first if you want them.

**Remove the app completely**: delete the app's folder and `~/.sessiondex`.
Nothing else is installed anywhere.

## Updating

```bash
git pull
npm install
npm run build
npm start
```

Your index and settings are kept.

## Troubleshooting

**`npm install` fails while building better-sqlite3.** It downloads a ready-made
binary for your Node.js version. If none exists for your platform, it compiles one
and needs build tools: Xcode Command Line Tools on macOS
(`xcode-select --install`), `build-essential` and `python3` on Linux, or the
"Desktop development with C++" workload of Visual Studio Build Tools on Windows.
Using an LTS Node.js version usually avoids this.

**`Error: The module was compiled against a different Node.js version`.** You
changed Node.js versions since installing. Run `npm rebuild better-sqlite3`.

**Port 3210 is in use.** Start it on another port:
`node scripts/next.mjs start -H 127.0.0.1 -p 3300` (the launcher keeps Next.js
telemetry off; see [Privacy](privacy.md)).

**"Forbidden: this app only serves localhost."** You opened it through an address
other than `127.0.0.1` or `localhost`, such as your computer's network name or IP.
That's on purpose; use <http://127.0.0.1:3210>.

**A session is missing.** Check that its folder is listed in Settings and not
paused, then click **Rescan now**. Files the last scan couldn't read are listed there.

**Messages missing after a Claude Code update.** Lines the parser doesn't
understand are skipped, not shown as errors (`npm run ingest` prints how many). A
line Claude Code is still writing is picked up on the next scan. If whole sessions
look empty after an update, the log format has probably changed; please
[open an issue](https://github.com/Manojooo7/local-claude-seassion-indexer/issues)
with the Claude Code version, but **don't paste your logs**.

**`Could not parse config.json`.** It was edited by hand and isn't valid JSON. Fix
it, or delete it to start with default settings (your index is kept).

## FAQ

**Do I need to install or run a database?** No. SQLite is a library that runs
inside the app and stores everything in `index.db`. There's no database server.

**Does it work on macOS, Windows and Linux?** It should run anywhere Node.js and
better-sqlite3 run. CI tests it on Linux; reports from other systems are welcome.

**Does it slow down Claude Code?** No. It only reads the log files, the same way
any program reads a file, and it reads each part of a file once.

**Can I use it from my phone?** Not over the network: it only answers on this
computer, because it has no login and your history is private. The layout does
work on a narrow screen.

**Will it keep sessions after Claude Code deletes them?** Yes, everything it has
indexed. Claude Code deletes logs older than `cleanupPeriodDays` (30 days by
default; you can raise it in Claude Code's settings). Keep the app scanning, or
start it now and then, so it sees sessions before they're deleted.
