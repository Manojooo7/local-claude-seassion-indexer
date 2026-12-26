import { SearchX } from "lucide-react";
import { getSearchView } from "@/hooks/search/search-view";
import type { SearchParams } from "@/lib/search-params";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { SessionList } from "@/components/sessions/session-list";
import { SearchForm } from "@/components/search/search-form";
import { SearchResults } from "@/components/search/search-results";

export function SearchView({ params }: { params: SearchParams }) {
  const view = getSearchView(params);
  const { current, hits, sessions } = view;
  const query = current.q;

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
      <SearchForm current={current} activeFilters={view.activeFilters} {...view.options} />

      {sessions && (
        <>
          <p className="text-sm text-muted-foreground" role="status">
            {view.sessionsSummary} matching the filters
          </p>
          {sessions.length ? (
            <SessionList sessions={sessions} />
          ) : (
            <EmptyState icon={SearchX} title="No sessions match these filters">
              Try a shorter part of the path, or turn a filter off.
            </EmptyState>
          )}
        </>
      )}

      {query && hits.length > 0 && (
        <p className="text-sm text-muted-foreground" role="status">
          {view.hitsSummary}
        </p>
      )}
      {query && hits.length === 0 && (
        <EmptyState icon={SearchX} title={`No matches for “${query}”`}>
          {view.noHitsHint}
        </EmptyState>
      )}

      <SearchResults hits={hits} clean={view.clean} />
    </div>
  );
}
