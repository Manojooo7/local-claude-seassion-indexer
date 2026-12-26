import { Star } from "lucide-react";
import { getStarredView } from "@/hooks/sessions/session-lists";
import { plural } from "@/lib/format";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { SessionFilters } from "@/components/sessions/session-filters";
import { SessionList } from "@/components/sessions/session-list";

export function StarredView() {
  const { sessions, chips } = getStarredView();
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-8">
      <PageHeader title="Starred" description={plural(sessions.length, "starred session")} />
      <SessionFilters current="starred" starred={chips.starred} tags={chips.tags} />
      {sessions.length ? (
        <SessionList sessions={sessions} />
      ) : (
        <EmptyState icon={Star} title="Nothing starred yet">
          Open a session and click the star next to its title to keep it here.
        </EmptyState>
      )}
    </div>
  );
}
