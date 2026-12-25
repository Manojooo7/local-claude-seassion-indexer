import Link from "next/link";
import { connection } from "next/server";
import { FolderSearch } from "lucide-react";
import { recentSessions, stats } from "@/lib/queries";
import { ago, plural } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { SessionList } from "@/components/session-list";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

export default async function Home() {
  await connection();
  const s = stats();
  const sessions = recentSessions(100);
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-8">
      <PageHeader
        title="Recent sessions"
        description={`${plural(s.sessions, "session")} in ${plural(s.projects, "project")} · last scan ${ago(s.lastIngest?.at)}`}
      />
      {sessions.length ? (
        <SessionList sessions={sessions} />
      ) : (
        <EmptyState icon={FolderSearch} title="No sessions yet">
          <p>Add the folder that holds your Claude Code logs, usually ~/.claude/projects.</p>
          <Button asChild size="sm" className="mt-4">
            <Link href="/settings">Open settings</Link>
          </Button>
        </EmptyState>
      )}
    </div>
  );
}
