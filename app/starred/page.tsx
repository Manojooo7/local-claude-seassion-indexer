import { connection } from "next/server";
import { Star } from "lucide-react";
import { recentSessions, starredCount } from "@/lib/queries";
import { allTags } from "@/lib/marks";
import { plural } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { SessionFilters } from "@/components/session-filters";
import { SessionList } from "@/components/session-list";
import { EmptyState } from "@/components/empty-state";

export default async function StarredPage() {
  await connection();
  const sessions = recentSessions(1000, undefined, { starred: true });
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-8">
      <PageHeader title="Starred" description={plural(sessions.length, "starred session")} />
      <SessionFilters current="starred" starred={starredCount()} tags={allTags()} />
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
