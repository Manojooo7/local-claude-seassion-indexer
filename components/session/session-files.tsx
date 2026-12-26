import Link from "next/link";
import { ChevronRight, Eye, FileText, Pencil } from "lucide-react";
import type { SessionFile } from "@/services/files";
import { fileHref, splitPath } from "@/lib/file-path";
import { plural } from "@/lib/format";

/** The files a session read or changed, each linking to every session that touched it. */
export function SessionFiles({ files, clean }: { files: SessionFile[]; clean: (t: string) => string }) {
  if (!files.length) return null;
  const changed = files.filter((f) => f.edits > 0).length;
  return (
    <details className="group rounded-lg border bg-card text-sm" data-testid="session-files">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-muted-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 transition-transform group-open:rotate-90" />
        <FileText className="size-4" />
        <span>
          Files: {plural(files.length, "file")}
          {changed > 0 && `, ${changed} changed`}
        </span>
      </summary>
      <ul className="border-t px-3 py-2">
        {files.map((f) => {
          const { dir, name } = splitPath(clean(f.path));
          return (
            <li key={f.path}>
              <Link
                href={fileHref(f.path)}
                title="Every session that touched this file"
                className="flex items-center gap-2 rounded px-1 py-1 hover:bg-accent/50"
              >
                {f.edits > 0 ? (
                  <Pencil className="size-3.5 shrink-0 text-muted-foreground" aria-label="Changed" />
                ) : (
                  <Eye className="size-3.5 shrink-0 text-muted-foreground" aria-label="Read" />
                )}
                <span className="min-w-0 flex-1 truncate font-mono text-xs">
                  <span className="text-muted-foreground">{dir}</span>
                  {name}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
