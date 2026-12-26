import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Pager } from "@/hooks/session/session-view";
import { Button } from "@/components/ui/button";

/** Earlier and Later links for a session that has more turns than fit on one page. */
export function SessionPager({ pager }: { pager: Pager }) {
  const { page, pages } = pager;
  return (
    <nav className="flex items-center justify-between gap-2 py-4" aria-label="Pages">
      <Button asChild={page > 1} variant="outline" size="sm" disabled={page <= 1}>
        {page > 1 ? (
          <Link href={pager.earlierHref}>
            <ChevronLeft /> Earlier
          </Link>
        ) : (
          <span>
            <ChevronLeft /> Earlier
          </span>
        )}
      </Button>
      <span className="text-xs tabular-nums text-muted-foreground">
        Turns {pager.first}–{pager.last} of {pager.total} · page {page} of {pages}
      </span>
      <Button asChild={page < pages} variant="outline" size="sm" disabled={page >= pages}>
        {page < pages ? (
          <Link href={pager.laterHref}>
            Later <ChevronRight />
          </Link>
        ) : (
          <span>
            Later <ChevronRight />
          </span>
        )}
      </Button>
    </nav>
  );
}
