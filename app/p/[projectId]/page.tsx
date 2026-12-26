import { connection } from "next/server";
import { ProjectView } from "@/components/sessions/project-view";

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
  return <ProjectView projectId={projectId} deleted={!!deleted} />;
}
