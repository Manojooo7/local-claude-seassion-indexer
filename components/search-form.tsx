"use client";

import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** A plain GET form: Radix Select and Switch submit through hidden inputs. */
export function SearchForm({
  q,
  project,
  includeTools,
  projects,
}: {
  q: string;
  project: string;
  includeTools: boolean;
  projects: { id: string; name: string }[];
}) {
  return (
    <form action="/search" role="search" className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-60 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input name="q" defaultValue={q} autoFocus placeholder="Search prompts and replies" aria-label="Search" className="pl-9" />
      </div>
      <Select name="project" defaultValue={project || "all"}>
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
        <Switch id="tools" name="tools" value="1" defaultChecked={includeTools} />
        <Label htmlFor="tools" className="font-normal">
          Tool output
        </Label>
      </div>
      <Button type="submit">Search</Button>
    </form>
  );
}
