import { filesPagePath, type FilesParams } from "@/hooks/files/files-view";
import { FileListView } from "@/components/files/file-list-view";
import { FileSessionsView } from "@/components/files/file-sessions-view";

/** One file's sessions when the URL names a file, else the list of files. */
export function FilesView({ params }: { params: FilesParams }) {
  const path = filesPagePath(params);
  return path ? <FileSessionsView path={path} /> : <FileListView params={params} />;
}
