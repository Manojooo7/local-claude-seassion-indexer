# Privacy

Your Claude Code history holds your code, your files, command output and often
secrets. Sessiondex is built so that none of it leaves your computer. This page
says exactly what it reads, what it writes and what it sends, how each promise is
enforced, and how to check it yourself.

## In short

- It reads the folders you add in Settings, and nothing else.
- It writes only to its own folder, `~/.sessiondex/`.
- It sends nothing to any server: no telemetry, no analytics, no crash reports, and
  no web fonts, scripts or images from other sites.
- It answers only requests from your own computer.
- It runs one program, and only when you click **Continue** and pick a terminal:
  a terminal window running `claude --resume`.
- If you add its MCP server to Claude Code, Claude can read your history through it.
  That is off until you add it, and what Claude reads goes into that conversation,
  with secrets masked.

## What it reads

- **The folders you add** (and `~/.claude/projects`, which it adds itself on first
  start if it exists). It lists them and reads the `.jsonl` files in them, plus
  `<session>/subagents/*.jsonl`. Files are opened **read-only**; nothing in them is
  ever changed, moved or deleted.
- **Its own `config.json` and `index.db`.**

It doesn't read anything else in `~/.claude`, such as your settings or
credentials, and it doesn't look at your projects' code: only what the logs
already contain.

## What it writes

Only `~/.sessiondex/` (or the folder in `SESSIONDEX_HOME`):

| File | Contents |
|---|---|
| `config.json` | The folders you added, their labels, and your two settings |
| `index.db` (+ `-wal`, `-shm`) | A copy of every message, tool call and tool result it has read, and how far it has read each file; your stars, tags and notes on sessions |

The index stores the text **unchanged**, so it contains whatever the logs
contain, secrets included. "Hide secrets" masks them on screen but not in the
file. Treat `index.db` like `~/.claude`: don't share, sync or commit it.

It doesn't write cookies, accounts or logs anywhere else. Your theme choice is
kept in the browser's local storage for this site.

## What it runs

Nothing, until you open the **Continue** menu on a session and pick **Resume in a
terminal** or **Continue as a copy in a terminal**. Then it writes a small script
to a new private folder in your temp directory and opens a terminal that runs it.
The script goes to the session's project folder and runs
`claude --resume <session id or log path>`, with `--fork-session` for a copy, then
deletes itself.

The page only sends the session's ID. The server looks the session up in the index
and builds the command itself, and an ID that isn't a UUID is refused, so no page
or message can make it run anything else. The same localhost and cross-site checks
as for every other button apply.

To check whether a session can still be resumed, it also looks for
`<session id>.jsonl` in Claude Code's projects folder.

## What it sends

Nothing. Specifically:

| Possible leak | How it's closed |
|---|---|
| Analytics, tracking, error reporting | There are none in the code, and no packages that add them |
| Next.js usage telemetry | Next.js sends anonymous usage events by default. Every `npm run` script starts Next through `scripts/next.mjs`, which turns it off (`NEXT_TELEMETRY_DISABLED=1`) |
| Web fonts or CDN scripts | Fonts (Geist) and all code are bundled with the app and served from it |
| Images in messages (`![](https://…)`) | Not loaded. They're shown as a placeholder with their address, because loading one would tell that server you opened the session |
| The browser loading anything from another site | A Content-Security-Policy header limits scripts, styles, images, fonts and requests to the app's own address. The browser refuses anything else, even if a bug elsewhere tried |
| Clicking a link in a message | Opens in a new tab with no `Referer`, so the other site doesn't see your local session address |
| Other devices on your network | The server binds to `127.0.0.1`, not your network address |
| Web pages you visit attacking it (DNS rebinding) | Every request whose `Host` isn't `localhost`, `127.0.0.1` or `[::1]` gets `403` |
| Other sites submitting forms to it (CSRF) | Next.js server actions reject requests from another origin; settings can't be changed from another site |
| Markup or scripts inside your logs | Messages are rendered as text and Markdown only; raw HTML in a log is shown, never run |

### The MCP server

The MCP server (`npm run mcp`, see the [guide](guide.md#let-claude-search-your-history))
sends nothing over the network either: it opens no port and answers only the Claude
Code (or Codex) process that started it, over that process's standard input and
output. But its whole purpose is to hand parts of your history to Claude, and Claude
Code sends its conversation to Anthropic as usual. So treat adding it like pasting
parts of your history into a chat. It masks secrets in everything it returns,
whatever the display setting, it can only read (never change the index or run
commands), and you can remove it with `claude mcp remove sessiondex`.

### The exceptions, all outside normal use

- **Installing and updating** (`npm install`, `git pull`) download packages from
  npm and code from GitHub, like any Node.js project.
- **`npm run dev`** (the development server, for working on the app's code) asks
  the npm registry once for Next.js's latest version number, to show an update
  hint. It sends no information about you or your data, and Next.js has no
  setting to turn it off. The normal `npm start` doesn't do this.
- **The tests** (`npm run test:e2e`) start their own copy of the app on port 3311
  with sample data in your temp folder. They never read your real history.

## Check it yourself

You don't have to take this page's word for it.

**Watch the network.** Open the browser's developer tools, go to the Network tab,
tick "Preserve log", and browse around. Every request goes to `127.0.0.1:3210`.

**Watch the process.** While the app is running:

```bash
# macOS / Linux: list the app's open network connections
lsof -i -a -p "$(pgrep -f 'next-server' | head -1)"
```

You should see it listening on `127.0.0.1:3210` and nothing else: no connections
to outside addresses.

**Check telemetry is off.**

```bash
node scripts/next.mjs telemetry status    # Status: Disabled
```

To turn Next.js telemetry off on your machine for every project, run
`npx next telemetry disable` once.

**Read the code.** The parts that matter are short:
`next.config.ts` (the browser policy), `proxy.ts` (the localhost guard),
`scripts/next.mjs` (telemetry), `components/common/markdown.tsx` (images and links) and
`services/ingest.ts` (the only code that opens your logs).

**Run the tests.** `e2e/privacy.spec.ts` browses every page, including a session
with a remote image, and fails if the browser makes a single request to anything
but the app. `e2e/security.spec.ts` checks the localhost guard. They run on every
pull request.

## Sharing your screen or a screenshot

Turn on **Settings → Hide secrets** (it's on by default). It masks common API key
formats, tokens, passwords, JWTs, private keys and `user:password@` in URLs. It's
pattern-based, so look over what's on screen before sharing: an unusual secret
format can still show.

Handoff notes and Markdown exports are always masked the same way, whatever the
setting, because they are made to leave the app. Read an export before you share it.

## Reporting a privacy problem

If you find a way the app sends data off your device or exposes it, please report
it privately as described in [SECURITY.md](../SECURITY.md), not in a public issue.
