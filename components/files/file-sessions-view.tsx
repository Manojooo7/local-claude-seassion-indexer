import Link from "next/link";
import { ChevronLeft, Eye, Pencil, SearchX } from "lucide-react";
import { getFileSessionsView } from "@/hooks/files/files-view";
import { plural } from "@/lib/format";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { CopyButton } from "@/components/common/copy-button";
import { SessionList } from "@/components/sessions/session-list";
import { Button } from "@/components/ui/button";

export function FileSessionsView({ path }: { path: string }) {
  const { shown, name, sessions, summary } = getFileSessionsView(path);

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
            {summary}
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
