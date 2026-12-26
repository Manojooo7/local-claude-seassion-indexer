"use client";

import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** A plain GET form for the files list: part of a path, and a project. */
export function FilesForm({
  text,
  projectId,
  projects,
}: {
  text: string;
  projectId: string;
  projects: { id: string; name: string }[];
}) {
  return (
    <form action="/files" role="search" className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-60 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          name="q"
          defaultValue={text}
          placeholder="Part of a path, like checkout.css or src/api"
          aria-label="Filter files"
          className="pl-9"
        />
      </div>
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
      <Button type="submit">Filter</Button>
    </form>
  );
}
