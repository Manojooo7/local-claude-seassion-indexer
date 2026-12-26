import Link from "next/link";
import { connection } from "next/server";
import { ChevronLeft, ChevronRight, Clock, Eye, FileText, Pencil, SearchX } from "lucide-react";
import { listProjects } from "@/lib/queries";
import { touchedFiles, fileSessions } from "@/lib/files";
import { fileHref, splitPath } from "@/lib/file-path";
import { readConfig } from "@/lib/config";
import { redact } from "@/lib/redact";
import { plural, when } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { FilesForm } from "@/components/files-form";
import { SessionList } from "@/components/session-list";
import { EmptyState } from "@/components/empty-state";
import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";

type Params = { path?: string | string[]; q?: string | string[]; project?: string | string[] };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const LIMIT = 500;

export default async function FilesPage({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  const params = await searchParams;
  const clean = readConfig().redactSecrets ? redact : (t: string) => t;
  const path = one(params.path);
  return path ? <OneFile path={path} clean={clean} /> : <AllFiles params={params} clean={clean} />;
}

function AllFiles({ params, clean }: { params: Params; clean: (t: string) => string }) {
  const text = one(params.q).trim();
  const project = one(params.project);
  const projectId = project && project !== "all" ? project : "";
  const { files, total } = touchedFiles({ text, projectId: projectId || undefined, limit: LIMIT });
  const filtered = Boolean(text || projectId);
  const projects = listProjects().map(({ id, name }) => ({ id, name }));

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-8">
      <PageHeader title="Files" description="Files that sessions read or changed. Open one to see every session that touched it." />
      <FilesForm text={text} projectId={projectId} projects={projects} />
      {total > 0 && (
        <p className="text-sm text-muted-foreground" role="status">
          {total > files.length
            ? `The ${files.length} most recently touched of ${total} files`
            : plural(total, "file")}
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
      ) : filtered ? (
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

function OneFile({ path, clean }: { path: string; clean: (t: string) => string }) {
  const sessions = fileSessions(path);
  const shown = clean(path);
  const { name } = splitPath(shown);
  const changed = sessions.filter((s) => s.edits > 0).length;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 md:px-8">
      <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
        <Link href="/files">
          <ChevronLeft />
          All files
        </Link>
      </Button>
      <PageHeader
        title={<span className="break-all font-mono">{name}</span>}
        description={<span className="break-all font-mono text-xs">{shown}</span>}
        actions={<CopyButton text={path} label="Copy path" />}
      />
      {sessions.length ? (
        <>
          <p className="text-sm text-muted-foreground" role="status">
            {plural(sessions.length, "session")}{" "}
            {changed === sessions.length
              ? "changed this file."
              : changed
                ? `touched this file, ${changed} of them changed it.`
                : "read this file."}
          </p>
          <SessionList
            sessions={sessions}
            extra={(s) => (
              <span className="inline-flex items-center gap-1.5" data-testid="file-touch">
                {s.edits > 0 ? <Pencil className="size-3.5" /> : <Eye className="size-3.5" />}
                {[s.edits && plural(s.edits, "edit"), s.reads && plural(s.reads, "read")].filter(Boolean).join(", ")}
              </span>
            )}
          />
        </>
      ) : (
        <EmptyState icon={SearchX} title="No session touched this file">
          The path has to match exactly.{" "}
          <Link href={`/files?q=${encodeURIComponent(name)}`} className="underline underline-offset-4">
            Look for files named {name}
          </Link>
          .
        </EmptyState>
      )}
    </div>
  );
}
