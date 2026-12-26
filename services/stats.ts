import "server-only";
// Usage stats: sessions over time, the tools Claude used most, and token usage. Every query
// joins the sessions table, so deleted or forgotten sessions never count.
import { db } from "./db";
import { bucketFor, bucketFormat, periods, rangeStart, type Bucket } from "../lib/stats-range";

export type TokenCounts = { input: number; output: number; cacheWrite: number; cacheRead: number };
export type PeriodStats = {
  key: string;
  label: string;
  start: number;
  sessions: number;
  tokens: TokenCounts & { total: number };
};
export type ToolCount = { name: string; calls: number; sessions: number };
export type ModelUsage = TokenCounts & { model: string; responses: number; total: number };

export type UsageStats = {
  bucket: Bucket;
  /** Start of the range (epoch ms), or null when there is nothing indexed. */
  start: number | null;
  totals: { sessions: number; prompts: number; toolCalls: number; tokens: TokenCounts & { total: number } };
  periods: PeriodStats[];
  tools: ToolCount[];
  models: ModelUsage[];
  /** Sessions in the range that have token usage at all (older Claude Code versions logged none). */
  sessionsWithUsage: number;
};

export type StatsQuery = {
  /** Days back from today, counting today; 0 for all time. */
  days: number;
  projectId?: string;
  now?: number;
};

const TOKEN_SUMS = `COALESCE(SUM(u.input_tokens), 0) AS input, COALESCE(SUM(u.output_tokens), 0) AS output,
  COALESCE(SUM(u.cache_write_tokens), 0) AS cacheWrite, COALESCE(SUM(u.cache_read_tokens), 0) AS cacheRead`;
const total = (t: TokenCounts) => t.input + t.output + t.cacheWrite + t.cacheRead;

export function usageStats({ days, projectId, now = Date.now() }: StatsQuery): UsageStats {
  const conn = db();
  const project = projectId ? " AND s.project_id = @projectId" : "";
  let start: number | null = days > 0 ? rangeStart(days, now) : null;
  if (start === null) {
    const first = conn
      .prepare(`SELECT MIN(s.started_at) AS t FROM sessions s WHERE s.started_at IS NOT NULL${project}`)
      .get({ projectId }) as { t: number | null };
    start = first.t;
  }
  const bucket = start === null ? "day" : bucketFor(start, now);
  const fmt = bucketFormat(bucket);
  const p = { start: start ?? 0, projectId, fmt };

  // Sessions count on the day they started; tokens and tool calls on the day they were used.
  const sessionRows = conn
    .prepare(
      `SELECT strftime(@fmt, s.started_at / 1000, 'unixepoch', 'localtime') AS key, COUNT(*) AS n,
         COALESCE(SUM(s.prompt_count), 0) AS prompts
       FROM sessions s WHERE s.started_at >= @start${project} GROUP BY key`
    )
    .all(p) as { key: string; n: number; prompts: number }[];
  const tokenRows = conn
    .prepare(
      `SELECT strftime(@fmt, u.ts / 1000, 'unixepoch', 'localtime') AS key, ${TOKEN_SUMS}
       FROM usage u JOIN sessions s ON s.id = u.session_id WHERE u.ts >= @start${project} GROUP BY key`
    )
    .all(p) as ({ key: string } & TokenCounts)[];

  const bySession = new Map(sessionRows.map((r) => [r.key, r]));
  const byTokens = new Map(tokenRows.map((r) => [r.key, r]));
  const zero: TokenCounts = { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 };
  const list: PeriodStats[] =
    start === null
      ? []
      : periods(start, bucket, now).map((d) => {
          const t = byTokens.get(d.key);
          const tokens = t ? { input: t.input, output: t.output, cacheWrite: t.cacheWrite, cacheRead: t.cacheRead } : zero;
          return { ...d, sessions: bySession.get(d.key)?.n ?? 0, tokens: { ...tokens, total: total(tokens) } };
        });

  const tools = conn
    .prepare(
      `SELECT m.tool_name AS name, COUNT(*) AS calls, COUNT(DISTINCT m.session_id) AS sessions
       FROM messages m JOIN sessions s ON s.id = m.session_id
       WHERE m.kind = 'tool_use' AND m.tool_name IS NOT NULL AND m.ts >= @start${project}
       GROUP BY m.tool_name ORDER BY calls DESC, name`
    )
    .all(p) as ToolCount[];

  const models = (
    conn
      .prepare(
        `SELECT COALESCE(u.model, 'Unknown') AS model, COUNT(*) AS responses, ${TOKEN_SUMS}
         FROM usage u JOIN sessions s ON s.id = u.session_id WHERE u.ts >= @start${project}
         GROUP BY COALESCE(u.model, 'Unknown')`
      )
      .all(p) as (TokenCounts & { model: string; responses: number })[]
  )
    .map((m) => ({ ...m, total: total(m) }))
    .sort((a, b) => b.total - a.total || a.model.localeCompare(b.model));

  const tokens = models.reduce<TokenCounts>(
    (a, m) => ({ input: a.input + m.input, output: a.output + m.output, cacheWrite: a.cacheWrite + m.cacheWrite, cacheRead: a.cacheRead + m.cacheRead }),
    { ...zero }
  );
  const withUsage = conn
    .prepare(
      `SELECT COUNT(DISTINCT u.session_id) AS n FROM usage u JOIN sessions s ON s.id = u.session_id
       WHERE u.ts >= @start${project}`
    )
    .get(p) as { n: number };

  return {
    bucket,
    start,
    totals: {
      sessions: sessionRows.reduce((a, r) => a + r.n, 0),
      prompts: sessionRows.reduce((a, r) => a + r.prompts, 0),
      toolCalls: tools.reduce((a, t) => a + t.calls, 0),
      tokens: { ...tokens, total: total(tokens) },
    },
    periods: list,
    tools,
    models,
    sessionsWithUsage: withUsage.n,
  };
}
