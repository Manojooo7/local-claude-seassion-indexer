import { Clock, FolderClosed } from "lucide-react";
import type { SearchHit } from "@/services/queries";
import { hitKindLabel } from "@/hooks/search/search-view";
import { when } from "@/lib/format";
import { Snippet } from "@/components/common/snippet";
import { Badge } from "@/components/ui/badge";

/** Matching blocks, each linking to its place in the session. */
export function SearchResults({ hits, clean }: { hits: SearchHit[]; clean: (t: string) => string }) {
  return (
    <ul className="space-y-2" data-testid="search-results">
      {hits.map((h) => (
        <li key={h.block}>
          {/* A plain link (full page load) so the browser highlights the #b- target; in-app
              navigation scrolls to it but does not apply :target styles. */}
          <a
            href={`/s/${h.id}?block=${h.block}#b-${h.block}`}
            className="block space-y-2 rounded-lg border bg-card p-4 transition-colors hover:bg-accent/50"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="text-sm font-medium">{h.title || "Untitled session"}</span>
              <Badge variant="secondary">{hitKindLabel(h.kind, h.agent)}</Badge>
            </div>
            <div className="flex flex-wrap gap-x-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <FolderClosed className="size-3.5" />
                {h.project_name}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-3.5" />
                {when(h.ts)}
              </span>
            </div>
            <p className="line-clamp-4 text-sm text-muted-foreground [&_mark]:text-foreground">
              <Snippet text={clean(h.snippet)} />
            </p>
          </a>
        </li>
      ))}
    </ul>
  );
}
