# Security

Claude History handles sensitive data: your Claude Code sessions, which include
code, file contents, command output and often secrets. Security and privacy
problems are taken seriously.

## Reporting a vulnerability

**Please don't open a public issue.** Report it privately through GitHub:
go to the repository's **Security** tab and choose **Report a vulnerability**
([direct link](https://github.com/Manojooo7/local-claude-seassion-indexer/security/advisories/new)).

Include what you found, how to reproduce it, and what an attacker could do with
it. Don't include real session logs; a made-up example is enough.

You should get a reply within a week. Once it's fixed, you'll be credited in the
release notes unless you'd rather not be.

## What counts

Anything that breaks the promises in [docs/privacy.md](docs/privacy.md), for example:

- The app sending any data off the device, or a page loading anything from another site
- Another device on the network, or a web page in your browser, reading the app's
  pages or data or changing its settings
- Content inside a session log running script or injecting markup in the app
- The app writing to, moving or deleting your session logs
- Secrets shown even though "Hide secrets" is on, when they match a documented format

## Out of scope

- Someone with access to your user account reading `~/.claude-history/index.db`.
  It's stored like `~/.claude` itself; use disk encryption.
- Running the app on a non-localhost address or behind a public proxy. It has no
  login and refuses such requests on purpose.
- Secrets in formats the masking doesn't claim to recognise (please do suggest
  new patterns in a normal issue).
- Vulnerabilities in dependencies without a way to exploit them through this app.
  Those are welcome as normal issues or dependency updates.

## Supported versions

Only the latest version on `main` gets fixes.
