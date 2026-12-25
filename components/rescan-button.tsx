"use client";

import { useActionState } from "react";
import { RefreshCw } from "lucide-react";
import { rescan, type FormState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function RescanButton() {
  const [state, action, pending] = useActionState<FormState>(rescan, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <Button variant="outline" size="sm" disabled={pending}>
        <RefreshCw className={cn(pending && "animate-spin")} />
        {pending ? "Scanning…" : "Rescan now"}
      </Button>
      {state.ok && (
        <p role="status" className="text-sm text-muted-foreground">
          {state.ok}
        </p>
      )}
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
