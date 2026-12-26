Sample session logs for trying the app without real data.

- `projects/` looks like `~/.claude/projects` (two projects).
- `backup/` is a single project folder holding a copy of one session, to show duplicates are stored once.
- `codex/` looks like `~/.codex` (Codex CLI): one session in `sessions/YYYY/MM/DD/rollout-…-<id>.jsonl`,
  with injected instructions, reasoning, shell calls (one failing), an `apply_patch` that changes
  one file and adds another, and token counts (one repeated, which must be counted once).

Includes a meta command line, a tool call with its result, thinking, a subagent message,
a fake secret (to see redaction), an unreadable line, an `ai-title` line, a `summary` line,
a file whose last line has no trailing newline, and a subagent log in
`<session>/subagents/` (with its own title line, which must not replace the session's).
