"use client";

import Link from "next/link";
import { ListFilter, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { agentLabel } from "@/lib/agents";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SINCE_OPTIONS, type ParsedSearch } from "@/lib/search-params";

/**
 * A plain GET form: Radix Select and Switch submit through hidden inputs. The extra filters sit
 * in a disclosure that starts open whenever one of them is on.
 */
export function SearchForm({
  current,
  activeFilters,
  projects,
  tools,
  agents = [],
  tags,
}: {
  current: ParsedSearch;
  activeFilters: number;
  projects: { id: string; name: string }[];
  tools: { name: string; calls: number }[];
  /** Sessions per coding tool. The filter shows only when sessions come from more than one. */
  agents?: { agent: string; sessions: number }[];
  tags: string[];
}) {
  const clear = new URLSearchParams();
  if (current.q) clear.set("q", current.q);
  if (current.projectId) clear.set("project", current.projectId);
  if (current.includeTools) clear.set("tools", "1");

  return (
    <form action="/search" role="search" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            defaultValue={current.q}
            autoFocus
            placeholder="Search prompts and replies"
            aria-label="Search"
            className="pl-9"
          />
        </div>
        <Select name="project" defaultValue={current.projectId || "all"}>
          <SelectTrigger className="w-44" aria-label="Project">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All projects</SelectItem>
            {projects.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex h-9 items-center gap-2 px-1">
          <Switch id="tools" name="tools" value="1" defaultChecked={current.includeTools} />
          <Label htmlFor="tools" className="font-normal">
            Tool output
          </Label>
        </div>
        <Button type="submit">Search</Button>
      </div>

      <details open={activeFilters > 0} className="group rounded-lg border bg-card" data-testid="search-filters">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm text-muted-foreground select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
          <ListFilter className="size-4" />
          Filters
          {activeFilters > 0 && (
            <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">{activeFilters}</span>
          )}
          {activeFilters > 0 && (
            <Link href={`/search?${clear}`} className="ml-auto text-xs underline-offset-4 hover:underline">
              Clear filters
            </Link>
          )}
        </summary>
        <div className="grid gap-3 border-t px-3 py-3 sm:grid-cols-2">
          {(agents.length > 1 || current.agent) && (
            <div className="space-y-1.5">
              <Label htmlFor="filter-app" className="text-xs text-muted-foreground">
                Written with
              </Label>
              <Select name="app" defaultValue={current.agent || "any"}>
                <SelectTrigger id="filter-app" className="w-full" aria-label="Written with">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any coding tool</SelectItem>
                  {current.agent && !agents.some((a) => a.agent === current.agent) && (
                    <SelectItem value={current.agent}>{agentLabel(current.agent)}</SelectItem>
                  )}
                  {agents.map((a) => (
                    <SelectItem key={a.agent} value={a.agent}>
                      {agentLabel(a.agent)} <span className="text-muted-foreground tabular-nums">{a.sessions}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="filter-tool" className="text-xs text-muted-foreground">
              Tool used
            </Label>
            <Select name="tool" defaultValue={current.tool || "any"}>
              <SelectTrigger id="filter-tool" className="w-full" aria-label="Tool used">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any tool</SelectItem>
                {/* A tool from an old link that is no longer in the index still shows as chosen. */}
                {current.tool && !tools.some((t) => t.name === current.tool) && (
                  <SelectItem value={current.tool}>{current.tool}</SelectItem>
                )}
                {tools.map((t) => (
                  <SelectItem key={t.name} value={t.name}>
                    {t.name} <span className="text-muted-foreground tabular-nums">{t.calls}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="filter-file" className="text-xs text-muted-foreground">
              File changed
            </Label>
            <Input id="filter-file" name="file" defaultValue={current.file} placeholder="Part of a path, like src/app.ts" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="filter-since" className="text-xs text-muted-foreground">
              When
            </Label>
            <Select name="since" defaultValue={current.since || "any"}>
              <SelectTrigger id="filter-since" className="w-full" aria-label="When">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any time</SelectItem>
                {SINCE_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end gap-4">
            {(tags.length > 0 || current.tag) && (
              <div className="min-w-0 flex-1 space-y-1.5">
                <Label htmlFor="filter-tag" className="text-xs text-muted-foreground">
                  Tag
                </Label>
                <Select name="tag" defaultValue={current.tag || "any"}>
                  <SelectTrigger id="filter-tag" className="w-full" aria-label="Tag">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">Any tag</SelectItem>
                    {current.tag && !tags.includes(current.tag) && <SelectItem value={current.tag}>#{current.tag}</SelectItem>}
                    {tags.map((t) => (
                      <SelectItem key={t} value={t}>
                        #{t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="flex h-9 items-center gap-2">
              <Switch id="starred" name="starred" value="1" defaultChecked={current.starred} />
              <Label htmlFor="starred" className="font-normal">
                Starred only
              </Label>
            </div>
          </div>
        </div>
      </details>
    </form>
  );
}
