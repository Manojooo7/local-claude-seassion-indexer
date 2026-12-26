import "server-only";
import { listProjects } from "@/services/queries";
import { allTags } from "@/services/marks";

/** What the sidebar lists: every project and every tag, with their session counts. */
export function getSidebar() {
  return {
    projects: listProjects().map(({ id, name, cwd, sessions }) => ({ id, name, cwd, sessions })),
    tags: allTags(),
  };
}
