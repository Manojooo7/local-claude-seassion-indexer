import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getProject, recentSessions } from "@/lib/queries";
import { SessionList } from "@/components/ui";

export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  await connection();
  const { projectId } = await params;
  const project = getProject(projectId);
  if (!project) notFound();

  return (
    <div className="mx-auto max-w-4xl p-8 space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">{project.name}</h1>
        <p className="font-mono text-xs muted">
          {project.cwd.startsWith("?") ? `${project.cwd.slice(1)} (guessed from the folder name)` : project.cwd}
        </p>
        <form action="/search" className="pt-2">
          <input type="hidden" name="project" value={project.id} />
          <input name="q" placeholder={`Search in ${project.name}…`} className="input max-w-md" />
        </form>
      </header>
      <SessionList sessions={recentSessions(1000, project.id)} showProject={false} />
    </div>
  );
}
