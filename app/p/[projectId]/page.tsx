import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Search } from "lucide-react";
import { getProject, recentSessions } from "@/lib/queries";
import { plural } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { DeletedNotice } from "@/components/deleted-notice";
import { SessionList } from "@/components/session-list";
import { Input } from "@/components/ui/input";

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ deleted?: string }>;
}) {
  await connection();
  const { projectId } = await params;
  const { deleted } = await searchParams;
  const project = getProject(projectId);
  if (!project) notFound();
  const guessed = project.cwd.startsWith("?");

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-8">
      <PageHeader
        title={project.name}
        description={
          <span className="font-mono text-xs">
            {guessed ? `${project.cwd.slice(1)} (guessed from the folder name)` : project.cwd}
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
      <SessionList sessions={recentSessions(1000, project.id)} showProject={false} />
    </div>
  );
}
