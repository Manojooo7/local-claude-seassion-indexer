import { Tag } from "lucide-react";
import { getTagView } from "@/hooks/sessions/session-lists";
import { plural } from "@/lib/format";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { SessionFilters } from "@/components/sessions/session-filters";
import { SessionList } from "@/components/sessions/session-list";

export function TagView({ segment }: { segment: string }) {
  const { tag, sessions, chips } = getTagView(segment);
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-8">
      <PageHeader title={`#${tag}`} description={plural(sessions.length, "session")} />
      <SessionFilters current={`tag:${tag}`} starred={chips.starred} tags={chips.tags} />
      {sessions.length ? (
        <SessionList sessions={sessions} />
      ) : (
        <EmptyState icon={Tag} title="No sessions with this tag">
          Tags you add on a session page show up here.
        </EmptyState>
      )}
    </div>
  );
}
