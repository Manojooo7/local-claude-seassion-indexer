import { connection } from "next/server";
import { Clock, FolderClosed, SearchX } from "lucide-react";
import { search, listProjects } from "@/lib/queries";
import { readConfig } from "@/lib/config";
import { redact } from "@/lib/redact";
import { when } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { SearchForm } from "@/components/search-form";
import { Snippet } from "@/components/snippet";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";

const KIND: Record<string, string> = {
  prompt: "Your prompt",
  text: "Claude",
  thinking: "Thinking",
  tool_use: "Tool call",
  tool_result: "Tool output",
};

type Search = { q?: string; project?: string; tools?: string };

export default async function SearchPage({ searchParams }: { searchParams: Promise<Search> }) {
  await connection();
  const { q = "", project = "", tools } = await searchParams;
  const projectId = project && project !== "all" ? project : "";
  const includeTools = tools === "1";
  const query = q.trim();
  const hits = query ? search(query, { projectId: projectId || undefined, includeTools }) : [];
  const projects = listProjects().map(({ id, name }) => ({ id, name }));
  const clean = readConfig().redactSecrets ? redact : (t: string) => t;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-8">
      <PageHeader
        title="Search"
        description={
          <>
            Words match in any order. End a word with <code className="rounded bg-muted px-1 font-mono text-xs">*</code> to
            match prefixes, like <code className="rounded bg-muted px-1 font-mono text-xs">migrat*</code>.
          </>
        }
      />
      <SearchForm q={q} project={projectId} includeTools={includeTools} projects={projects} />

      {query && hits.length > 0 && (
        <p className="text-sm text-muted-foreground" role="status">
          {hits.length === 100 ? "Top 100 matches" : `${hits.length} ${hits.length === 1 ? "match" : "matches"}`}
        </p>
      )}
      {query && hits.length === 0 && (
        <EmptyState icon={SearchX} title={`No matches for “${query}”`}>
          {includeTools ? "Try fewer or shorter words." : "Try fewer words, or turn on tool output."}
        </EmptyState>
      )}

      <ul className="space-y-2" data-testid="search-results">
        {hits.map((h) => (
          <li key={h.block}>
            {/* A plain link (full page load) so the browser highlights the #b- target; in-app
                navigation scrolls to it but does not apply :target styles. */}
            <a
              href={`/s/${h.id}?block=${h.block}#b-${h.block}`}
              className="block space-y-2 rounded-lg border bg-card p-4 transition-colors hover:bg-accent/50"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="text-sm font-medium">{h.title || "Untitled session"}</span>
                <Badge variant="secondary">{KIND[h.kind] ?? h.kind}</Badge>
              </div>
              <div className="flex flex-wrap gap-x-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <FolderClosed className="size-3.5" />
                  {h.project_name}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="size-3.5" />
                  {when(h.ts)}
                </span>
              </div>
              <p className="line-clamp-4 text-sm text-muted-foreground [&_mark]:text-foreground">
                <Snippet text={clean(h.snippet)} />
              </p>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
