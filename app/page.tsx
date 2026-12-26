import Link from "next/link";
import { connection } from "next/server";
import { FolderSearch } from "lucide-react";
import { recentSessions, starredCount, stats } from "@/lib/queries";
import { allTags } from "@/lib/marks";
import { SessionFilters } from "@/components/session-filters";
import { ago, plural } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { DeletedNotice } from "@/components/deleted-notice";
import { SessionList } from "@/components/session-list";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

export default async function Home({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  await connection();
  const { deleted } = await searchParams;
  const s = stats();
  const sessions = recentSessions(100);
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-8">
      <PageHeader
        title="Recent sessions"
        description={`${plural(s.sessions, "session")} in ${plural(s.projects, "project")} · last scan ${ago(s.lastIngest?.at)}`}
      />
      {deleted && <DeletedNotice />}
      <SessionFilters current="all" starred={starredCount()} tags={allTags()} />
      {sessions.length ? (
        <SessionList sessions={sessions} />
      ) : (
        <EmptyState icon={FolderSearch} title="No sessions yet">
          <p>Add the folder that holds your Claude Code logs, usually ~/.claude/projects, or Codex&apos;s, ~/.codex/sessions.</p>
          <Button asChild size="sm" className="mt-4">
            <Link href="/settings">Open settings</Link>
          </Button>
        </EmptyState>
      )}
    </div>
  );
}
