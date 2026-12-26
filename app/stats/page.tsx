import Link from "next/link";
import { connection } from "next/server";
import { BarChart3 } from "lucide-react";
import { listProjects } from "@/lib/queries";
import { usageStats, type TokenCounts } from "@/lib/stats";
import { compactNumber, parseRange } from "@/lib/stats-range";
import { plural } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { StatsForm } from "@/components/stats-form";
import { EmptyState } from "@/components/empty-state";
import { BarList, ColumnChart, TableView } from "@/components/stats-charts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Params = { range?: string | string[]; project?: string | string[] };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
/** Tools listed by name; the rest are added up in one "Other tools" row. */
const TOP_TOOLS = 12;

const TOKEN_KINDS: { key: keyof TokenCounts; label: string; hint: string }[] = [
  { key: "input", label: "Input", hint: "New input Claude read: your prompts, tool output and files" },
  { key: "output", label: "Output", hint: "What Claude wrote, thinking and tool calls included" },
  { key: "cacheWrite", label: "Cache writes", hint: "Input stored in the prompt cache for later turns" },
  { key: "cacheRead", label: "Cache reads", hint: "Input read back from the prompt cache" },
];

function TokenDetail({ t }: { t: TokenCounts }) {
  return (
    <dl className="mt-1 grid grid-cols-[auto_auto] gap-x-3 text-muted-foreground">
      {TOKEN_KINDS.map((k) => (
        <div key={k.key} className="contents">
          <dt>{k.label}</dt>
          <dd className="text-right tabular-nums">{compactNumber(t[k.key])}</dd>
        </div>
      ))}
    </dl>
  );
}

function Tile({ label, value, hint, testId }: { label: string; value: string; hint?: string; testId?: string }) {
  return (
    <div className="rounded-lg border bg-card px-4 py-3" title={hint} data-testid={testId}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{value}</div>
    </div>
  );
}

export default async function StatsPage({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  const params = await searchParams;
  const range = parseRange(one(params.range));
  const projects = listProjects().map(({ id, name }) => ({ id, name }));
  const project = one(params.project);
  const projectId = projects.some((p) => p.id === project) ? project : "";
  const s = usageStats({ days: range.days, projectId: projectId || undefined });
  const per = s.bucket === "month" ? "month" : "day";

  const header = (
    <>
      <PageHeader title="Stats" description="How you use Claude Code and Codex: sessions over time, the tools used most, and tokens." />
      <StatsForm range={range.value} projectId={projectId} projects={projects} />
    </>
  );

  if (!projects.length) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-8">
        <PageHeader title="Stats" />
        <EmptyState icon={BarChart3} title="Nothing indexed yet">
          <Link href="/settings" className="underline underline-offset-4">
            Add a folder
          </Link>{" "}
          to see stats.
        </EmptyState>
      </div>
    );
  }

  const shownTools = s.tools.slice(0, TOP_TOOLS);
  const rest = s.tools.slice(TOP_TOOLS);
  const toolRows = [
    ...shownTools.map((t) => ({
      key: t.name,
      label: <span className="font-mono">{t.name}</span>,
      value: t.calls,
      href: `/search?tool=${encodeURIComponent(t.name)}${projectId ? `&project=${projectId}` : ""}`,
      hint: `${t.name}: ${plural(t.calls, "call")} in ${plural(t.sessions, "session")}`,
    })),
    ...(rest.length
      ? [{ key: "__other", label: `${plural(rest.length, "other tool")}`, value: rest.reduce((a, t) => a + t.calls, 0) }]
      : []),
  ];
  const noUsage = s.totals.sessions - s.sessionsWithUsage;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-8">
      {header}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4" role="group" aria-label="Totals">
        <Tile label="Sessions" value={s.totals.sessions.toLocaleString()} hint="Sessions started in this range" testId="stat-sessions" />
        <Tile label="Prompts" value={s.totals.prompts.toLocaleString()} hint="Prompts you typed in those sessions" testId="stat-prompts" />
        <Tile label="Tool calls" value={s.totals.toolCalls.toLocaleString()} hint="Subagents' calls included" testId="stat-tools" />
        <Tile label="Tokens" value={compactNumber(s.totals.tokens.total)} hint={s.totals.tokens.total.toLocaleString() + " tokens"} testId="stat-tokens" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Sessions per {per}</h2>
          </CardTitle>
          <CardDescription>Counted on the {per} each session started.</CardDescription>
        </CardHeader>
        <CardContent>
          <ColumnChart
            testId="sessions-chart"
            label={`Sessions per ${per}`}
            columns={s.periods.map((p) => ({ key: p.key, label: p.label, value: p.sessions }))}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Most-used tools</h2>
          </CardTitle>
          <CardDescription>Tool calls in this range, subagents included. Open a tool to see the sessions that used it.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {toolRows.length ? (
            <>
              <BarList rows={toolRows} testId="tools-chart" />
              <TableView
                head={["Tool", "Calls", "Sessions"]}
                rows={s.tools.map((t) => [<span key="n" className="font-mono">{t.name}</span>, t.calls.toLocaleString(), t.sessions.toLocaleString()])}
              />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">No tool calls in this range.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Tokens per {per}</h2>
          </CardTitle>
          <CardDescription>
            Input, output and prompt cache tokens, as Claude Code and Codex logged them, subagents included.
            {noUsage > 0 && ` ${plural(noUsage, "session")} in this range logged no token usage.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {TOKEN_KINDS.map((k) => (
              <Tile key={k.key} label={k.label} value={compactNumber(s.totals.tokens[k.key])} hint={k.hint} testId={`tokens-${k.key}`} />
            ))}
          </div>
          <ColumnChart
            testId="tokens-chart"
            label={`Tokens per ${per}`}
            format={compactNumber}
            columns={s.periods.map((p) => ({
              key: p.key,
              label: p.label,
              value: p.tokens.total,
              detail: p.tokens.total ? <TokenDetail t={p.tokens} /> : undefined,
            }))}
          />
          {s.models.length > 0 && (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-left text-sm" data-testid="model-table">
                <thead className="bg-muted text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-1.5 font-medium">Model</th>
                    <th className="px-3 py-1.5 text-right font-medium">Responses</th>
                    {TOKEN_KINDS.map((k) => (
                      <th key={k.key} className="px-3 py-1.5 text-right font-medium">
                        {k.label}
                      </th>
                    ))}
                    <th className="px-3 py-1.5 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {s.models.map((m) => (
                    <tr key={m.model}>
                      <td className="px-3 py-1.5 font-mono text-xs whitespace-nowrap">{m.model}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{m.responses.toLocaleString()}</td>
                      {TOKEN_KINDS.map((k) => (
                        <td key={k.key} className="px-3 py-1.5 text-right tabular-nums" title={m[k.key].toLocaleString()}>
                          {compactNumber(m[k.key])}
                        </td>
                      ))}
                      <td className="px-3 py-1.5 text-right font-medium tabular-nums" title={m.total.toLocaleString()}>
                        {compactNumber(m.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
