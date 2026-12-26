import { connection } from "next/server";
import { Tag } from "lucide-react";
import { recentSessions, starredCount } from "@/lib/queries";
import { allTags, normalizeTag } from "@/lib/marks";
import { plural } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { SessionFilters } from "@/components/session-filters";
import { SessionList } from "@/components/session-list";
import { EmptyState } from "@/components/empty-state";

/** Next.js may hand over the segment still encoded; a bare "%" in a decoded tag must not throw. */
function decoded(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export default async function TagPage({ params }: { params: Promise<{ tag: string }> }) {
  await connection();
  const tag = normalizeTag(decoded((await params).tag));
  const sessions = tag ? recentSessions(1000, undefined, { tag }) : [];
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-8">
      <PageHeader title={`#${tag}`} description={plural(sessions.length, "session")} />
      <SessionFilters current={`tag:${tag}`} starred={starredCount()} tags={allTags()} />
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
