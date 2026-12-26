# Architecture

Sessiondex is a single Next.js app that runs on your computer. One Node.js
process reads Claude Code's log files, keeps a SQLite index of them, and renders
pages from that index. There is no separate backend, no database server and no
client-side data fetching.

```mermaid
flowchart LR
  subgraph disk["Your disk"]
    logs[".jsonl session logs<br/>~/.claude/projects, backups…"]
    cfg["~/.sessiondex/config.json"]
    idx[("~/.sessiondex/index.db<br/>SQLite + FTS5")]
  end
  subgraph proc["Node.js process (127.0.0.1:3210)"]
    ingest["Indexer<br/>services/ingest.ts + lib/parser.ts"]
    timer["Startup + rescan timer<br/>instrumentation.ts"]
    pages["Server components<br/>app/**/page.tsx"]
    actions["Server actions<br/>services/actions/"]
    guard["Host guard<br/>proxy.ts"]
  end
  browser["Your browser"]

  logs -- "read-only, incremental" --> ingest
  timer --> ingest
  ingest --> idx
  cfg <--> actions
  actions --> ingest
  idx --> pages
  browser -- "GET pages / POST forms" --> guard --> pages & actions
  pages -- "HTML (CSP: self only)" --> browser
```

## Design choices

| Choice | Why |
|---|---|
| **Local web app**, not a desktop app or CLI | A browser gives search, links, Markdown and code formatting for free, and Next.js needs no packaging. Binding to `127.0.0.1` keeps it private |
| **SQLite** in one file | Full-text search (FTS5) over millions of rows in milliseconds, with no server to install. Search, paging and counts become SQL instead of loading every log into memory |
| **Keep a copy** rather than read logs on each request | Claude Code deletes old logs; the index keeps them. And a 300 MB session is read once, not on every page view |
| **Server components** and plain HTML forms | Pages are rendered on the server straight from SQLite. Search is a `GET` form, so results have a URL you can bookmark or go back to. Very little JavaScript runs in the browser |
| **Native `<details>`** for message blocks | A long session has thousands of blocks. `<details>` collapses tool calls with no JavaScript per block, and the browser's Find opens them |
| **Defensive parser** | The log format isn't a public API. The parser reads every field as optional and skips what it doesn't recognise, so a format change degrades gracefully instead of crashing |

## Code layout

The code is in four layers, and each one only calls the layer below it:

```
app/          pages     read the URL and render one view component. No logic, no data.
components/   UI        what things look like. Get their data from hooks.
hooks/        logic     what to show and what a click does. Get data from services.
services/     data      the SQLite index, config.json, log folders, the terminal, server actions.
lib/          helpers   pure functions with no data access, used by every layer.
```

A page such as `app/s/[sessionId]/page.tsx` only reads its params and renders
`<SessionView>`. `SessionView` calls `getSessionView()` in `hooks/session/`, which
asks `services/queries.ts` for the rows, works out turns, pages and links, and returns
everything the components draw.

Hooks come in two kinds, because server components can't call React hooks:

- **Server hooks**, `get…View()` in `hooks/<area>/<area>-view.ts`. Plain functions,
  marked `server-only`, called by async server components.
- **Client hooks**, `use…()` in `hooks/<area>/use-….ts`. Real React hooks with state,
  called by client components. They call server actions in `services/actions/`.

```
app/                       routes only: each page renders one view component
  layout.tsx               fonts and <AppShell>
  s/[sessionId]/export/    Markdown download (route handler, calls a hook)
components/
  ui/                      shadcn/ui primitives, owned by this repo
  common/                  shared pieces: page header, empty state, confirm dialog, Markdown…
  layout/                  app shell, sidebar, theme
  sessions/                session lists: recent, project, starred, tag
  session/                 one session: header, notes, files, pager, turns, blocks, handoff
  search/, files/, stats/, settings/
hooks/                     same areas as components/
  common/display.ts        the text cleaner that follows the "Hide secrets" setting
  session/session-view.ts  turns, paging and links for the session page
  session/use-star.ts …    client hooks: star, tags and note, continue, delete
  settings/use-….ts        add folder, rescan, folder actions, restore, preferences
services/
  actions/                 server actions: folders.ts, sessions.ts, marks.ts
  config.ts                config.json, data folder, folder detection
  db.ts                    connection and schema
  ingest.ts                scanning and incremental indexing
  queries.ts               read queries and search
  marks.ts                 stars, tags and notes on sessions
  files.ts, stats.ts       the files view and the stats page
  forget.ts                deleting sessions and forgetting removed folders
  resume-target.ts         finding a session's log on disk so it can be resumed
  terminal.ts              opening a terminal that runs claude --resume
  mcp-tools.ts             the MCP tools: search, list, read a session, file history (always masked)
lib/
  parser.ts, codex-parser.ts  one .jsonl line → typed rows
  turns.ts                 grouping blocks into turns, paging
  redact.ts                secret masking
  resume.ts                resume and fork commands
  handoff.ts, export.ts    handoff note and Markdown export (always masked)
  mcp-protocol.ts          a small MCP server over JSON-RPC lines (no dependencies)
  mcp-setup.ts             the `claude mcp add` / `codex mcp add` commands shown in Settings
  search-params.ts, stats-range.ts, file-path.ts, format.ts, markers.ts, agents.ts, utils.ts
proxy.ts                   rejects requests not addressed to localhost
instrumentation.ts         first scan on startup, then the rescan loop
scripts/next.mjs           runs Next.js with telemetry off
scripts/ingest.ts          `npm run ingest`: scan from the command line
scripts/mcp.ts             `npm run mcp`: the MCP server over stdin/stdout
tests/unit/                Vitest: parser, ingest, redaction, paging, components
e2e/                       Playwright: the app in a real browser
fixtures/                  sample logs used by tests and the demo
```

## Where the data comes from

Claude Code writes one file per session:

```
~/.claude/projects/
  -Users-me-code-shop-api/            one folder per working directory
    <session-id>.jsonl                one JSON object per line, appended as you work
    <session-id>/subagents/agent-*.jsonl   subagent (Task/Agent tool) logs
```

Each line is an event: a user message, an assistant message, a summary, a title,
or bookkeeping. Messages carry `uuid`, `parentUuid`, `timestamp`, `cwd`,
`gitBranch`, `isSidechain` and a `message.content` that is either a string or a
list of content blocks (`text`, `thinking`, `tool_use`, `tool_result`, `image`).

`lib/parser.ts` turns one line into one of:

- **message**: role (`user`, `assistant`, `system`) and a list of blocks, each with
  a kind: `prompt` (text you typed), `text` (Claude's reply), `thinking`,
  `tool_use` (input as JSON), `tool_result`, or `meta` (system and command
  messages). A block's text is cut at 100,000 characters.
- **title**, **summary**: an AI-generated title or a compaction summary.
- **context**: a line with only `cwd`/`gitBranch`, used to place the session.
- **skip**: anything else, including lines that aren't valid JSON.

## The index

`services/db.ts` creates the schema on first open. The database runs in WAL mode, so
reads never wait for a scan that is writing.

```mermaid
erDiagram
  projects ||--o{ sessions : has
  sessions ||--o{ messages : has
  messages ||--|| messages_fts : "indexed by"
  files }o--|| sessions : "feeds"
  projects {
    text id PK "hash of cwd"
    text cwd
    text name
    int last_activity
  }
  sessions {
    text id PK "Claude Code session id"
    text project_id
    text title
    text ai_title
    text summary
    text git_branch
    int started_at
    int ended_at
    int message_count
    int prompt_count
  }
  messages {
    int rowid PK
    text id UK "session:uuid:block"
    text uuid
    text session_id
    text role
    text kind
    text text
    text tool_name
    text tool_use_id
    int is_error
    int is_sidechain
    int ts
  }
  files {
    text path PK
    text source_id
    text session_id
    int size
    int mtime_ms
    int byte_offset
    int bad_lines
  }
```

- **One row per content block**, not per line, so a tool call and its result can
  be shown, searched and linked separately. `rowid` is the block's address: search
  links go to `/s/<session>?block=<rowid>#b-<rowid>`.
- **`messages.id` is `<session>:<uuid>:<block index>`** and unique. Inserts use
  `INSERT OR IGNORE`, so reading the same session from two folders (live and
  backup), or re-reading a file, never creates duplicates.
- **`messages_fts`** is an FTS5 index over `messages.text` (external content,
  `unicode61` tokenizer), kept in sync by triggers.
- **A project's id** is a short SHA-1 of its working directory, so the same project
  from different folders or computers lines up. If a log has no `cwd` yet, the
  folder name is decoded as a guess (`-Users-me-app` → `/Users/me/app`) and
  replaced once a real `cwd` appears.
- **`files`** records how far each log has been read.
- **`meta`** holds the last scan's result for the Settings page.
- **`session_marks`** (star, note) and **`session_tags`** hold what the user adds
  to a session. They are keyed by session ID with no foreign key, so they survive
  rescans and a delete followed by a restore; every query joins them to `sessions`,
  so marks of a session that is not indexed are never shown or counted.

## Indexing

`ingestAll()` in `services/ingest.ts` runs at startup, on the rescan timer
(`instrumentation.ts`, every 60 s by default), on **Rescan now**, and after adding
a folder. Only one scan runs at a time; callers that arrive during a scan share
its result.

For each enabled folder:

1. **Detect the layout** (`detectSource`): a projects folder (subfolders with
   `.jsonl`) or a single project folder.
2. **List session files** and subagent logs. The file name is the session id;
   subagent logs belong to the session whose folder they're in.
3. **Skip unchanged files**: same size and modification time as last time.
4. **Read only what's new.** Logs are append-only, so reading resumes from
   `files.byte_offset`. If a file got smaller, it was rewritten and is read again
   from the start.
5. **Read in 1 MiB batches** of complete lines. Each batch is parsed, inserted and
   its new offset saved **in one transaction**, so the index and the offset never
   disagree. While a file is unfinished its `mtime_ms` is stored as `-1`, so a scan
   interrupted by a crash or `Ctrl+C` resumes from the last committed batch.
6. **Yield between batches and files**, so the server keeps answering pages during
   a long first scan.
7. **Hold back a last line without a newline** unless it's complete JSON: Claude
   Code may still be writing it. It's picked up on the next scan.
8. **Refresh the changed sessions**: start and end time, counts, and the title
   (AI title, else summary, else your first prompt). Then update projects' last
   activity and drop sessions and projects that ended up empty.

Lines are split on raw bytes, so a multi-byte UTF-8 character that falls across a
read boundary is decoded whole.

## Rendering a session

`app/s/[sessionId]/page.tsx` is built so that a 100,000-block session costs about
as much as a short one:

1. **Outline**: `sessionOutline()` loads every block of the session *without its
   text*: rowid, uuid, role, kind, tool fields, flags and timestamp. That's cheap.
2. **Turns**: `buildTurns()` (`lib/turns.ts`, pure and unit-tested) groups blocks
   into turns, a turn being one prompt and everything until the next prompt. It
   hides thinking, meta and subagent blocks unless their toggle is on, and pairs
   each tool result with its tool call.
3. **Page**: `paginate()` takes 150 turns. With `?block=<rowid>` (from search), the
   page holding that block is chosen, and the toggles it needs (thinking, subagents)
   are turned on, so a deep link always lands on a visible block.
4. **Text for this page only**: `blockTexts()` fetches the text of just the blocks
   on screen, in one query.
5. **Render**: `components/session/session-blocks.tsx` draws each block. Prompts and
   replies are Markdown (`react-markdown`, no raw HTML, images replaced by a
   placeholder). Tool calls are `<details>` with a one-line label from
   `toolLabel()`. A run of subagent turns is framed once. All text passes through
   `redact()` when "Hide secrets" is on.

The view state lives in the URL (`?thinking=1&meta=1&page=2`), so every view can
be linked, reloaded and navigated with Back.

## Search

`search()` in `services/queries.ts`:

- Each word is quoted before being passed to FTS5 `MATCH`, so `AND`, `NEAR`,
  quotes and other FTS syntax in your input are plain text and can't break the
  query. A trailing `*` keeps prefix matching.
- Searches `prompt` and `text` blocks, or all kinds with **Tool output**.
- Ranks by `bm25`, returns up to 100 hits with an FTS `snippet()` around the
  match. The snippet's highlight markers are control characters (`\u0002`,
  `\u0003`) that can't occur in normal text; `components/common/snippet.tsx` turns them
  into `<mark>` after the text is escaped, so log content can never inject markup.

## Security model

The threat model is **a private app on a personal computer**: the data is
sensitive, the user is trusted, and everything else (other devices on the
network, web pages open in the same browser, content inside the logs) is not.

| Threat | Defence | Where |
|---|---|---|
| Other machines on the network | Listen on `127.0.0.1` only | `package.json` scripts |
| DNS rebinding: a website points its domain at `127.0.0.1` and reads pages | Reject any request whose `Host` isn't `localhost`, `127.0.0.1` or `[::1]` | `proxy.ts` |
| Cross-site form posts (CSRF) to change settings | Next.js server actions check the request's `Origin` against its `Host` | built into Next.js |
| Malicious content in logs (a tool output with HTML, a `javascript:` link) | React escapes text; Markdown renders without raw HTML; unsafe URLs are dropped | `components/common/markdown.tsx` |
| Tracking pixels and data exfiltration through images | Images aren't loaded; CSP allows only same-origin requests | `components/common/markdown.tsx`, `next.config.ts` |
| Leaking the local URL through links | `Referrer-Policy: no-referrer`, links have `rel="noreferrer"` | `next.config.ts` |
| Framing the app in another site (clickjacking) | `frame-ancestors 'none'` | `next.config.ts` |
| Secrets visible while screen sharing | Pattern-based masking at display time | `lib/redact.ts` |
| A page or log making the app run a command | Opening a terminal takes only a session ID, checked as a UUID and looked up in the index; the server builds the fixed `claude --resume` command itself | `services/actions/sessions.ts`, `lib/resume.ts`, `services/terminal.ts` |
| Secrets leaving in a handoff note or an export | Both are always masked, whatever the display setting | `lib/handoff.ts`, `lib/export.ts` |
| Secrets reaching Claude through the MCP server | Every tool answer is masked, whatever the display setting; search excerpts are cut from the masked text, so a secret can't be cut in half before masking | `services/mcp-tools.ts` |
| Text in old logs (a fetched web page, say) steering Claude through the MCP server | The tools can only read: no tool writes the index, runs a command or opens a network connection. It talks only over the stdio of the process that started it | `services/mcp-tools.ts`, `scripts/mcp.ts` |
| Telemetry from the framework | `NEXT_TELEMETRY_DISABLED=1` for every script | `scripts/next.mjs` |

Out of scope: someone with access to your user account can read `index.db`, just
as they can read `~/.claude`. The index isn't encrypted; use your operating
system's disk encryption.

## Testing

- **Unit and component tests** (`tests/unit/`, Vitest): the parser against real
  log shapes, redaction patterns, turn grouping and paging, formatting, a full
  ingest of `fixtures/` (incremental reads, duplicates across folders, subagents,
  interrupted scans, UTF-8 split across batches), and components rendered with
  Testing Library in jsdom.
- **End-to-end tests** (`e2e/`, Playwright): a production build on port 3311 with
  its own data folder, filled from `fixtures/` and a generated 400-turn session.
  They cover browsing, theme, the session view, paging, search deep links,
  settings, the localhost guard, and that no page makes a request off the device.
- **CI** (`.github/workflows/ci.yml`) runs typecheck, unit tests, build and the
  end-to-end tests on every pull request.

## Known limits

- **One user, one computer.** No login, so it must stay on `localhost`.
- **The log format can change** with Claude Code updates. New block types are
  skipped until the parser learns them.
- **Search is word-based.** No fuzzy matching or semantic search; `test` doesn't
  match `testing` unless you write `test*`.
- **Blocks are cut at 100,000 characters**, so the end of a very large tool output
  isn't stored.
- **Removing a folder keeps its sessions** in the index. That's deliberate (the
  index is a backup), but it means clearing data takes deleting `index.db`.
