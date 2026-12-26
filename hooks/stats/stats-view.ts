import "server-only";
import { listProjects } from "@/services/queries";
import { usageStats } from "@/services/stats";
import { parseRange } from "@/lib/stats-range";
import { plural } from "@/lib/format";

export type StatsParams = { range?: string | string[]; project?: string | string[] };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
/** Tools listed by name; the rest are added up in one "Other tools" row. */
const TOP_TOOLS = 12;

export type ToolRow = { key: string; name: string; calls: number; href?: string; hint?: string; other?: boolean };

/** Usage over a time range, for every project or one. `empty` when nothing is indexed yet. */
export function getStatsView(params: StatsParams) {
  const range = parseRange(one(params.range));
  const projects = listProjects().map(({ id, name }) => ({ id, name }));
  const project = one(params.project);
  const projectId = projects.some((p) => p.id === project) ? project : "";
  const stats = usageStats({ days: range.days, projectId: projectId || undefined });

  const rest = stats.tools.slice(TOP_TOOLS);
  const toolRows: ToolRow[] = [
    ...stats.tools.slice(0, TOP_TOOLS).map((t) => ({
      key: t.name,
      name: t.name,
      calls: t.calls,
      href: `/search?tool=${encodeURIComponent(t.name)}${projectId ? `&project=${projectId}` : ""}`,
      hint: `${t.name}: ${plural(t.calls, "call")} in ${plural(t.sessions, "session")}`,
    })),
    ...(rest.length
      ? [{ key: "__other", name: plural(rest.length, "other tool"), calls: rest.reduce((a, t) => a + t.calls, 0), other: true }]
      : []),
  ];

  return {
    empty: projects.length === 0,
    range: range.value,
    projectId,
    projects,
    stats,
    per: stats.bucket === "month" ? "month" : "day",
    toolRows,
    sessionsWithoutUsage: stats.totals.sessions - stats.sessionsWithUsage,
  };
}

export type StatsView = ReturnType<typeof getStatsView>;
