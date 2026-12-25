"use client";

import { useState, useTransition } from "react";
import { LoaderCircle } from "lucide-react";
import type { FormState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

/**
 * A button that asks before running a server action. Used for deletes from the index, which
 * cannot be undone from the logs once Claude Code has cleaned them up.
 */
export function ConfirmAction({
  action,
  children,
  label,
  title,
  description,
  confirmLabel,
  destructive = true,
  variant = "outline",
  size = "sm",
  className,
}: {
  action: () => Promise<FormState | void>;
  children: React.ReactNode;
  /** Accessible name of the trigger button, when its content is only an icon. */
  label?: string;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  variant?: "outline" | "ghost" | "destructive";
  size?: "sm" | "icon-sm";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [state, setState] = useState<FormState>({});

  const run = () =>
    start(async () => {
      const r = await action();
      setState(r ?? {});
      setOpen(false);
    });

  return (
    <div className="flex flex-wrap items-center gap-3">
      <AlertDialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <AlertDialogTrigger asChild>
          <Button variant={variant} size={size} aria-label={label} className={className}>
            {children}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">{description}</div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            {/* Not AlertDialogAction: that closes the dialog before the action has finished. */}
            <Button variant={destructive ? "destructive" : "default"} onClick={run} disabled={pending}>
              {pending && <LoaderCircle className="animate-spin" />}
              {confirmLabel}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {state.ok && (
        <p role="status" className="text-sm text-muted-foreground">
          {state.ok}
        </p>
      )}
      {state.error && (
        <p role="alert" className={cn("text-sm text-destructive")}>
          {state.error}
        </p>
      )}
    </div>
  );
}
