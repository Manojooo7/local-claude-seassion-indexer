import { notFound } from "next/navigation";
import { getSessionView, type SessionQuery } from "@/hooks/session/session-view";
import { cn } from "@/lib/utils";
import { SessionHeader } from "@/components/session/session-header";
import { SessionNotes } from "@/components/session/session-notes";
import { SessionFiles } from "@/components/session/session-files";
import { SessionPager } from "@/components/session/session-pager";
import { SessionTurns } from "@/components/session/session-turns";

/** One session: its header, tags and note, the files it touched, and one page of its turns. */
export function SessionView({ sessionId, query }: { sessionId: string; query: SessionQuery }) {
  const view = getSessionView(sessionId, query);
  if (!view) notFound();
  const pager = view.pager && <SessionPager pager={view.pager} />;

  return (
    <div className="mx-auto max-w-4xl px-4 md:px-8">
      <SessionHeader view={view} />
      <div className="space-y-3 pt-4">
        <SessionNotes sessionId={view.session.id} tags={view.marks.tags} note={view.marks.note} knownTags={view.knownTags} />
        <SessionFiles files={view.files} clean={view.clean} />
      </div>
      {pager}
      <div className={cn("space-y-4", !pager && "pt-6")}>
        <SessionTurns groups={view.groups} target={view.targetRowid} clean={view.clean} />
        {!view.hasTurns && <p className="py-10 text-center text-sm text-muted-foreground">This session has no visible messages.</p>}
      </div>
      <div className="pb-10">{pager}</div>
    </div>
  );
}
