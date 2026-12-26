import Link from "next/link";
import { ChevronRight, Clock, FolderClosed, GitBranch, MessageSquare, NotebookPen, Star, Timer } from "lucide-react";
import type { ListedSession } from "@/services/queries";
import { duration, plural, when } from "@/lib/format";
import { AgentBadge } from "@/components/common/agent-badge";

export function SessionList<S extends ListedSession>({
  sessions,
  showProject = true,
  extra,
}: {
  sessions: S[];
  showProject?: boolean;
  /** More details for a session, shown at the end of its line of details. */
  extra?: (s: S) => React.ReactNode;
}) {
  return (
    <ul className="divide-y overflow-hidden rounded-lg border bg-card" data-testid="session-list">
      {sessions.map((s) => {
        const d = duration(s.started_at, s.ended_at);
        return (
          <li key={s.id}>
            <Link
              href={`/s/${s.id}`}
              className="group flex items-center gap-4 px-4 py-3 transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 focus-visible:outline-none"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5">
                  {s.starred && <Star className="size-3.5 shrink-0 fill-current text-amber-500" aria-label="Starred" />}
                  <span className="truncate text-sm font-medium">{s.title || "Untitled session"}</span>
                  <AgentBadge agent={s.agent} />
                  {s.hasNote && <NotebookPen className="size-3.5 shrink-0 text-muted-foreground" aria-label="Has a note" />}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  {showProject && (
                    <span className="inline-flex items-center gap-1.5" title={s.project_cwd}>
                      <FolderClosed className="size-3.5" />
                      {s.project_name}
                    </span>
                  )}
                  {s.git_branch && s.git_branch !== "HEAD" && (
                    <span className="inline-flex items-center gap-1.5">
                      <GitBranch className="size-3.5" />
                      {s.git_branch}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="size-3.5" />
                    {when(s.ended_at)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MessageSquare className="size-3.5" />
                    {plural(s.prompt_count, "prompt")}
                  </span>
                  {d && (
                    <span className="inline-flex items-center gap-1.5">
                      <Timer className="size-3.5" />
                      {d}
                    </span>
                  )}
                  {s.tags.length > 0 && (
                    <span className="inline-flex flex-wrap gap-1" aria-label="Tags">
                      {s.tags.map((t) => (
                        <span key={t} className="rounded border bg-secondary px-1.5 text-[11px] leading-4 text-secondary-foreground">
                          {t}
                        </span>
                      ))}
                    </span>
                  )}
                  {extra?.(s)}
                </div>
              </div>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-muted-foreground" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
