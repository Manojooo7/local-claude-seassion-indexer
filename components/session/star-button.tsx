"use client";

import { Star } from "lucide-react";
import { useStar } from "@/hooks/session/use-star";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** The star next to a session's title. */
export function StarButton({ sessionId, starred }: { sessionId: string; starred: boolean }) {
  const { on, pending, error, toggle } = useStar(sessionId, starred);
  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={toggle}
        disabled={pending}
        aria-pressed={on}
        aria-label={on ? "Remove star" : "Star this session"}
        title={on ? "Remove star" : "Star this session"}
        className={cn("shrink-0", on ? "text-amber-500 hover:text-amber-600" : "text-muted-foreground")}
      >
        <Star className={cn("size-5", on && "fill-current")} />
      </Button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </>
  );
}
