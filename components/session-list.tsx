import Link from "next/link";
import { ChevronRight, Clock, FolderClosed, GitBranch, MessageSquare, Timer } from "lucide-react";
import type { SessionRow } from "@/lib/queries";
import { duration, plural, when } from "@/lib/format";

export function SessionList({ sessions, showProject = true }: { sessions: SessionRow[]; showProject?: boolean }) {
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
                <div className="truncate text-sm font-medium">{s.title || "Untitled session"}</div>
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
