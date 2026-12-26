import Link from "next/link";
import { FolderSearch } from "lucide-react";
import { getRecentSessionsView } from "@/hooks/sessions/session-lists";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { DeletedNotice } from "@/components/sessions/deleted-notice";
import { SessionFilters } from "@/components/sessions/session-filters";
import { SessionList } from "@/components/sessions/session-list";
import { Button } from "@/components/ui/button";

export function RecentSessionsView({ deleted }: { deleted: boolean }) {
  const { summary, sessions, chips } = getRecentSessionsView();
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-8">
      <PageHeader title="Recent sessions" description={summary} />
      {deleted && <DeletedNotice />}
      <SessionFilters current="all" starred={chips.starred} tags={chips.tags} />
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
