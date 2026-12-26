import "server-only";
import { listProjects } from "@/services/queries";
import { touchedFiles, fileSessions } from "@/services/files";
import { splitPath } from "@/lib/file-path";
import { plural } from "@/lib/format";
import { displayText } from "@/hooks/common/display";

export type FilesParams = { path?: string | string[]; q?: string | string[]; project?: string | string[] };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
/** Most files the list shows. */
const LIMIT = 500;

/** The files page shows one file's sessions when ?path= is set, else the list of files. */
export const filesPagePath = (params: FilesParams) => one(params.path);

/** Files that sessions read or changed, filtered by part of a path and a project. */
export function getFileListView(params: FilesParams) {
  const text = one(params.q).trim();
  const project = one(params.project);
  const projectId = project && project !== "all" ? project : "";
  const { files, total } = touchedFiles({ text, projectId: projectId || undefined, limit: LIMIT });
  return {
    text,
    projectId,
    projects: listProjects().map(({ id, name }) => ({ id, name })),
    files,
    total,
    summary: total > files.length ? `The ${files.length} most recently touched of ${total} files` : plural(total, "file"),
    filtered: Boolean(text || projectId),
    clean: displayText(),
  };
}

/** Every session that touched one file. */
export function getFileSessionsView(path: string) {
  const clean = displayText();
  const sessions = fileSessions(path);
  const shown = clean(path);
  const changed = sessions.filter((s) => s.edits > 0).length;
  return {
    path,
    shown,
    name: splitPath(shown).name,
    sessions,
    summary: `${plural(sessions.length, "session")} ${
      changed === sessions.length
        ? "changed this file."
        : changed
          ? `touched this file, ${changed} of them changed it.`
          : "read this file."
    }`,
  };
}
