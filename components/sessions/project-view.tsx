import { notFound } from "next/navigation";
import { Search } from "lucide-react";
import { getProjectView } from "@/hooks/sessions/session-lists";
import { plural } from "@/lib/format";
import { PageHeader } from "@/components/common/page-header";
import { DeletedNotice } from "@/components/sessions/deleted-notice";
import { SessionList } from "@/components/sessions/session-list";
import { Input } from "@/components/ui/input";

export function ProjectView({ projectId, deleted }: { projectId: string; deleted: boolean }) {
  const view = getProjectView(projectId);
  if (!view) notFound();
  const { project, folder, sessions } = view;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-8">
      <PageHeader
        title={project.name}
        description={
          <span className="font-mono text-xs">
            {folder}
            <span className="font-sans"> · {plural(project.sessions, "session")}</span>
          </span>
        }
      />
      {deleted && <DeletedNotice />}
      <form action="/search" role="search" className="relative max-w-md">
        <input type="hidden" name="project" value={project.id} />
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input name="q" placeholder={`Search in ${project.name}`} aria-label={`Search in ${project.name}`} className="pl-9" />
      </form>
      <SessionList sessions={sessions} showProject={false} />
    </div>
  );
}
