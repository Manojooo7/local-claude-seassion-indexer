import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ChevronLeft, ShieldCheck } from "lucide-react";
import { getSession, handoffRows } from "@/lib/queries";
import { buildHandoff } from "@/lib/handoff";
import { CopyButton } from "@/components/copy-button";
import { PageHeader } from "@/components/page-header";

export default async function HandoffPage({ params }: { params: Promise<{ sessionId: string }> }) {
  await connection();
  const { sessionId } = await params;
  const session = getSession(sessionId);
  if (!session) notFound();
  const note = buildHandoff(session, handoffRows(sessionId));

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-8">
      <Link
        href={`/s/${session.id}`}
        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-3.5" />
        {session.title || "Untitled session"}
      </Link>
      <PageHeader
        title="Start fresh with a handoff note"
        description={
          <>
            Paste this as the first message of a new Claude Code or Codex session. It sums up what you asked, which files changed
            and where the session ended, without reloading every message. It works even when the original log is gone.
          </>
        }
        actions={<CopyButton label="Copy note" text={note} />}
      />
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="size-3.5" />
        Things that look like secrets are masked in this note, whatever the display setting says. Check it before you
        share it.
      </p>
      <pre
        data-handoff
        className="max-h-[70vh] overflow-auto rounded-md border bg-muted/40 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap"
      >
        {note}
      </pre>
    </div>
  );
}
