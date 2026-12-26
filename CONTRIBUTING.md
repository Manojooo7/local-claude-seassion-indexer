# Contributing

Thanks for helping. Bug reports, fixes, docs and ideas are all welcome.

## Ground rules

- **Never share real session logs**, in issues, pull requests or test fixtures.
  They contain code, file contents and often secrets. Write a small made-up log
  that shows the problem instead (see `fixtures/` for the shape).
- **Keep it local.** Changes must not make the app contact anything off the
  device: no analytics, CDNs, remote fonts, update checks or AI calls. The
  privacy e2e test fails if a page makes any off-device request.
- **Don't modify the user's logs.** The app opens them read-only.
- Small, focused pull requests are easier to review than big ones. For a larger
  change, open an issue first to talk it through.

## Set up

You need Node.js 20.9 or newer.

```bash
git clone https://github.com/Manojooo7/local-claude-seassion-indexer.git
cd local-claude-seassion-indexer
npm install
npx playwright install chromium          # once, for the e2e tests
```

Run it against the sample logs so your own history stays out of the way:

```bash
SESSIONDEX_HOME=/tmp/ch-dev npm run dev        # http://127.0.0.1:3210
# then add <repo>/fixtures/projects in Settings
```

## Checks

Run these before opening a pull request; CI runs the same:

```bash
npm run typecheck
npm test               # Vitest: unit and component tests
npm run build
npm run test:e2e       # Playwright: the built app in Chromium
```

The e2e tests build the app, start it on port 3311 with data in your temp
folder, and never touch `~/.sessiondex`.

## Where things go

See [docs/architecture.md](docs/architecture.md) for how the pieces fit. Pages render
components, components get data and actions from hooks, and hooks call services; only
services touch the index, files or the terminal. In short:

| Change | Where | Test it in |
|---|---|---|
| Reading a new kind of log line | `lib/parser.ts` | `tests/unit/parser.test.ts`, plus a line in `fixtures/` |
| Scanning and indexing | `services/ingest.ts` | `tests/unit/ingest*.test.ts` |
| Queries and search | `services/queries.ts` | `tests/unit/ingest.test.ts` |
| Turns and paging | `lib/turns.ts` | `tests/unit/turns.test.ts` |
| A new secret pattern | `lib/redact.ts` | `tests/unit/redact.test.ts` |
| A page | `app/` renders one view from `components/<area>/` | a spec in `e2e/` |
| What a page shows or a button does | `hooks/<area>/` | a component test in `tests/unit/` or a spec in `e2e/` |
| Reading or writing data | `services/`, server actions in `services/actions/` | `tests/unit/` |

**When Claude Code changes its log format**: add a made-up sample of the new line
to `fixtures/` and a failing test first, then change the parser. Keep reading
old formats too; people have old logs.

**UI**: use the shadcn/ui components in `components/ui/` and Lucide icons. Add a
new primitive with `npx shadcn@latest add <name>`. No emoji in the UI.

**Database schema**: `services/db.ts` uses `CREATE … IF NOT EXISTS`, so new tables and
indexes are fine. Changing an existing table needs a migration for existing
`index.db` files; say so in the pull request.

## Commits and pull requests

- Write commit messages that say what changed and why, in plain sentences.
- One logical change per commit.
- Fill in the pull request template: what changed, why, and how you tested it.
- By contributing, you agree your contribution is licensed under the project's
  [MIT License](LICENSE).

## Reporting bugs

Open an issue with the bug template. Include your OS, Node.js and Claude Code
versions, what you did and what happened. For security or privacy problems, see
[SECURITY.md](SECURITY.md) instead.
