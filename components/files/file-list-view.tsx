import Link from "next/link";
import { ChevronRight, Clock, FileText, Pencil, SearchX } from "lucide-react";
import { getFileListView, type FilesParams } from "@/hooks/files/files-view";
import { fileHref, splitPath } from "@/lib/file-path";
import { plural, when } from "@/lib/format";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { FilesForm } from "@/components/files/files-form";

export function FileListView({ params }: { params: FilesParams }) {
  const view = getFileListView(params);
  const { files, clean } = view;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-8">
      <PageHeader title="Files" description="Files that sessions read or changed. Open one to see every session that touched it." />
      <FilesForm text={view.text} projectId={view.projectId} projects={view.projects} />
      {view.total > 0 && (
        <p className="text-sm text-muted-foreground" role="status">
          {view.summary}
        </p>
      )}
      {files.length ? (
        <ul className="divide-y overflow-hidden rounded-lg border bg-card" data-testid="file-list">
          {files.map((f) => {
            const { dir, name } = splitPath(clean(f.path));
            return (
              <li key={f.path}>
                <Link
                  href={fileHref(f.path)}
                  title={clean(f.path)}
                  className="group flex items-center gap-4 px-4 py-3 transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 focus-visible:outline-none"
                >
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="truncate font-mono text-sm">
                      <span className="text-muted-foreground">{dir}</span>
                      <span className="font-medium">{name}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>{plural(f.sessions, "session")}</span>
                      {f.changed > 0 && (
                        <span className="inline-flex items-center gap-1.5">
                          <Pencil className="size-3.5" />
                          changed in {f.changed}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="size-3.5" />
                        {when(f.last_at)}
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-muted-foreground" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : view.filtered ? (
        <EmptyState icon={SearchX} title="No files match">
          Try a shorter part of the path, or all projects.
        </EmptyState>
      ) : (
        <EmptyState icon={FileText} title="No files yet">
          Files appear here once an indexed session reads or edits one.
        </EmptyState>
      )}
    </div>
  );
}
