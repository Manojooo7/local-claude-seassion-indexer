// Which file a tool call names. Pure, so the database can call it and tests need no setup.

/** Tools that read or change a single file, named in file_path (notebook_path for notebooks). */
export const READ_TOOLS = ["Read", "NotebookRead"] as const;
export const CHANGE_TOOLS = ["Edit", "MultiEdit", "Write", "NotebookEdit"] as const;
export const TOUCH_TOOLS = [...READ_TOOLS, ...CHANGE_TOOLS] as const;

/**
 * The file a tool call names, read from its JSON input. The input may have been cut at the
 * block size limit and no longer parse, so the path is found in the raw text.
 */
export function toolFilePath(input: string): string | undefined {
  const m = /"(?:file_path|notebook_path)"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(input);
  if (!m) return undefined;
  try {
    return JSON.parse(`"${m[1]}"`) as string;
  } catch {
    return m[1];
  }
}

/** A path split for display: the folder part, dimmed, and the file name. */
export function splitPath(p: string): { dir: string; name: string } {
  const i = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
  return i < 0 ? { dir: "", name: p } : { dir: p.slice(0, i + 1), name: p.slice(i + 1) || p };
}

/** Link to the files view for one path. */
export const fileHref = (path: string) => `/files?path=${encodeURIComponent(path)}`;

/** Codex's file-editing tool. Its input is a patch that can touch several files. */
export const PATCH_TOOL = "apply_patch";

/**
 * Files a patch adds, changes, deletes or moves to, from its "*** Update File: path" headers.
 * Paths are as Codex wrote them, often relative to the session's folder.
 */
export function patchFiles(patch: string): string[] {
  const out: string[] = [];
  for (const m of patch.matchAll(/^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/gm)) {
    const p = m[1].trim();
    if (p && !out.includes(p)) out.push(p);
  }
  return out;
}

/** A path from a patch made absolute against the session's folder (a "?" cwd was guessed). */
export function resolveIn(cwd: string, p: string): string {
  if (/^(\/|[A-Za-z]:[\\/]|\\\\)/.test(p)) return p;
  const dir = cwd.replace(/^\?/, "");
  if (!dir) return p;
  const sep = dir.includes("\\") && !dir.includes("/") ? "\\" : "/";
  return dir.replace(/[\\/]+$/, "") + sep + p.replace(/^\.[\\/]/, "");
}
