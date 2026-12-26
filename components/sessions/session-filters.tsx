import Link from "next/link";
import { Star } from "lucide-react";
import type { TagCount } from "@/services/marks";
import { cn } from "@/lib/utils";

const chip =
  "inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors hover:bg-accent [&_svg]:size-3.5";
const on = "border-primary bg-primary text-primary-foreground hover:bg-primary/90";

/**
 * All, Starred and one link per tag, above a list of sessions. Shown only once something is
 * starred or tagged, so a fresh install stays uncluttered.
 */
export function SessionFilters({
  current,
  starred,
  tags,
}: {
  /** "all", "starred", or the tag shown. */
  current: string;
  starred: number;
  tags: TagCount[];
}) {
  if (!starred && !tags.length) return null;
  return (
    <nav aria-label="Filter sessions" className="flex flex-wrap gap-2">
      <Link href="/" className={cn(chip, current === "all" && on)} aria-current={current === "all" ? "page" : undefined}>
        All
      </Link>
      <Link
        href="/starred"
        className={cn(chip, current === "starred" && on)}
        aria-current={current === "starred" ? "page" : undefined}
      >
        <Star />
        Starred <span className="tabular-nums opacity-70">{starred}</span>
      </Link>
      {tags.map((t) => {
        const active = current === `tag:${t.tag}`;
        return (
          <Link
            key={t.tag}
            href={`/tags/${encodeURIComponent(t.tag)}`}
            className={cn(chip, active && on)}
            aria-current={active ? "page" : undefined}
          >
            #{t.tag} <span className="tabular-nums opacity-70">{t.sessions}</span>
          </Link>
        );
      })}
    </nav>
  );
}
