import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { getStatsView, type StatsParams } from "@/hooks/stats/stats-view";
import { compactNumber } from "@/lib/stats-range";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { StatsForm } from "@/components/stats/stats-form";
import { StatTile } from "@/components/stats/stat-tile";
import { TOKEN_KINDS, TokenDetail } from "@/components/stats/token-kinds";
import { ModelTable } from "@/components/stats/model-table";
import { BarList, ColumnChart, TableView } from "@/components/stats/stats-charts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { plural } from "@/lib/format";

export function StatsView({ params }: { params: StatsParams }) {
  const view = getStatsView(params);
  const { stats: s, per } = view;

  if (view.empty) {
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

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-8">
      <PageHeader title="Stats" description="How you use Claude Code and Codex: sessions over time, the tools used most, and tokens." />
      <StatsForm range={view.range} projectId={view.projectId} projects={view.projects} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4" role="group" aria-label="Totals">
        <StatTile label="Sessions" value={s.totals.sessions.toLocaleString()} hint="Sessions started in this range" testId="stat-sessions" />
        <StatTile label="Prompts" value={s.totals.prompts.toLocaleString()} hint="Prompts you typed in those sessions" testId="stat-prompts" />
        <StatTile label="Tool calls" value={s.totals.toolCalls.toLocaleString()} hint="Subagents' calls included" testId="stat-tools" />
        <StatTile
          label="Tokens"
          value={compactNumber(s.totals.tokens.total)}
          hint={s.totals.tokens.total.toLocaleString() + " tokens"}
          testId="stat-tokens"
        />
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
          {view.toolRows.length ? (
            <>
              <BarList
                testId="tools-chart"
                rows={view.toolRows.map((t) => ({
                  key: t.key,
                  label: t.other ? t.name : <span className="font-mono">{t.name}</span>,
                  value: t.calls,
                  href: t.href,
                  hint: t.hint,
                }))}
              />
              <TableView
                head={["Tool", "Calls", "Sessions"]}
                rows={s.tools.map((t) => [
                  <span key="n" className="font-mono">
                    {t.name}
                  </span>,
                  t.calls.toLocaleString(),
                  t.sessions.toLocaleString(),
                ])}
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
            {view.sessionsWithoutUsage > 0 && ` ${plural(view.sessionsWithoutUsage, "session")} in this range logged no token usage.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {TOKEN_KINDS.map((k) => (
              <StatTile key={k.key} label={k.label} value={compactNumber(s.totals.tokens[k.key])} hint={k.hint} testId={`tokens-${k.key}`} />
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
          {s.models.length > 0 && <ModelTable models={s.models} />}
        </CardContent>
      </Card>
    </div>
  );
}
