"use client";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RANGES } from "@/lib/stats-range";

/** A plain GET form for the stats page: a time range and a project. */
export function StatsForm({
  range,
  projectId,
  projects,
}: {
  range: string;
  projectId: string;
  projects: { id: string; name: string }[];
}) {
  return (
    <form action="/stats" className="flex flex-wrap items-center gap-2">
      <Select name="range" defaultValue={range}>
        <SelectTrigger className="w-40" aria-label="Time range">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {RANGES.map((r) => (
            <SelectItem key={r.value} value={r.value}>
              {r.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select name="project" defaultValue={projectId || "all"}>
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
      <Button type="submit">Show</Button>
    </form>
  );
}
