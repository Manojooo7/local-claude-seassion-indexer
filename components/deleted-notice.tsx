import Link from "next/link";
import { CircleCheck } from "lucide-react";

/** Shown after a session was deleted, which redirects here with ?deleted=1. */
export function DeletedNotice() {
  return (
    <p role="status" className="flex items-center gap-2 rounded-md border bg-muted/40 p-3 text-sm">
      <CircleCheck className="size-4 shrink-0 text-emerald-600 dark:text-emerald-500" aria-hidden />
      <span>
        Session deleted from the index. Its log was not touched.{" "}
        <Link href="/settings#deleted" className="underline underline-offset-4">
          Restore it in Settings
        </Link>
      </span>
    </p>
  );
}
