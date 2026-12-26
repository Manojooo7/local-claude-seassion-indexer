import Link from "next/link";
import { Bot, Brain, CalendarClock, ChevronRight, Download, FolderClosed, GitBranch, MessageSquare, Timer } from "lucide-react";
import type { SessionView } from "@/hooks/session/session-view";
import { plural, when } from "@/lib/format";
import { AgentBadge } from "@/components/common/agent-badge";
import { ContinueMenu } from "@/components/session/continue-menu";
import { DeleteSessionButton } from "@/components/session/delete-session-button";
import { StarButton } from "@/components/session/star-button";
import { Button } from "@/components/ui/button";

const meta = "inline-flex items-center gap-1.5 [&_svg]:size-3.5";

/** The sticky top of a session: where it is, its title and star, its details and its actions. */
export function SessionHeader({ view }: { view: SessionView }) {
  const { session, show } = view;
  return (
    <header className="sticky top-14 z-10 -mx-4 border-b bg-background/95 px-4 pt-6 pb-4 backdrop-blur md:top-0 md:-mx-8 md:px-8">
      <nav className="flex items-center gap-1 text-xs text-muted-foreground" aria-label="Breadcrumb">
        <Link href={`/p/${session.project_id}`} className="inline-flex items-center gap-1.5 hover:text-foreground">
          <FolderClosed className="size-3.5" />
          {session.project_name}
        </Link>
        <ChevronRight className="size-3.5" />
        <span>Session</span>
      </nav>
      <div className="mt-2 flex items-start gap-1">
        <h1 className="text-xl font-semibold tracking-tight">{session.title || "Untitled session"}</h1>
        <StarButton sessionId={session.id} starred={view.marks.starred} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        <AgentBadge agent={session.agent} />
        <span className={meta}>
          <CalendarClock />
          {when(session.started_at)}
        </span>
        {view.duration && (
          <span className={meta}>
            <Timer />
            {view.duration}
          </span>
        )}
        {session.git_branch && session.git_branch !== "HEAD" && (
          <span className={meta}>
            <GitBranch />
            {session.git_branch}
          </span>
        )}
        <span className={meta}>
          <MessageSquare />
          {plural(session.prompt_count, "prompt")}
        </span>
        <span className="flex-1" />
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant={show.thinking ? "secondary" : "outline"} size="sm">
            <Link href={view.toggleHrefs.thinking} aria-pressed={show.thinking}>
              <Brain />
              Thinking
            </Link>
          </Button>
          <Button asChild variant={show.meta ? "secondary" : "outline"} size="sm">
            <Link href={view.toggleHrefs.meta} aria-pressed={show.meta}>
              <Bot />
              System & subagents
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            {/* A plain link: the export is a file download, not a page to prefetch. */}
            <a href={view.exportHref} download title="Download this session as Markdown, with secrets masked">
              <Download />
              Export
            </a>
          </Button>
          <ContinueMenu
            sessionId={session.id}
            commands={view.commands}
            handoffHref={view.handoffHref}
            cannotResume={view.cannotResume}
          />
          <DeleteSessionButton sessionId={session.id} agentLabel={view.agentLabel} />
        </div>
      </div>
    </header>
  );
}
