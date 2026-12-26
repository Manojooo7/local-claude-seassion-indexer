import "server-only";
import { getProject, recentSessions, starredCount, stats } from "@/services/queries";
import { allTags, normalizeTag } from "@/services/marks";
import { ago, plural } from "@/lib/format";

/** The All / Starred / tag chips above a list of sessions. */
function filterChips() {
  return { starred: starredCount(), tags: allTags() };
}

/** The home page: the 100 most recent sessions and a line about the index. */
export function getRecentSessionsView() {
  const s = stats();
  return {
    summary: `${plural(s.sessions, "session")} in ${plural(s.projects, "project")} · last scan ${ago(s.lastIngest?.at)}`,
    sessions: recentSessions(100),
    chips: filterChips(),
  };
}

/** One project's sessions, or null when the project isn't in the index. */
export function getProjectView(projectId: string) {
  const project = getProject(projectId);
  if (!project) return null;
  // A cwd starting with "?" was guessed from the log folder's name.
  const guessed = project.cwd.startsWith("?");
  return {
    project,
    folder: guessed ? `${project.cwd.slice(1)} (guessed from the folder name)` : project.cwd,
    sessions: recentSessions(1000, project.id),
  };
}

export function getStarredView() {
  return { sessions: recentSessions(1000, undefined, { starred: true }), chips: filterChips() };
}

/** Next.js may hand over the segment still encoded; a bare "%" in a decoded tag must not throw. */
function decoded(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** Sessions with one tag. `segment` is the tag as it appears in the URL. */
export function getTagView(segment: string) {
  const tag = normalizeTag(decoded(segment));
  return { tag, sessions: tag ? recentSessions(1000, undefined, { tag }) : [], chips: filterChips() };
}
