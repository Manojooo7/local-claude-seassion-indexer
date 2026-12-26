"use client";

import Link from "next/link";
import { ChevronDown, Copy, CopyPlus, FileText, LoaderCircle, Play, SquareTerminal } from "lucide-react";
import { useContinueSession } from "@/hooks/session/use-continue-session";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * Ways to pick a session up again: resume it, continue it as a copy (a fork, which leaves the
 * original untouched), or start fresh from a handoff note. Without `commands` the original log
 * is gone, so only the handoff note is offered.
 */
export function ContinueMenu({
  sessionId,
  commands,
  handoffHref,
  cannotResume = "The original log is gone, so Claude Code can't resume this session.",
}: {
  sessionId: string;
  commands: { resume: string; fork: string } | null;
  handoffHref: string;
  /** Shown instead of the resume items when `commands` is null. */
  cannotResume?: string;
}) {
  const { pending, state, openTerminal, copyCommand } = useContinueSession(sessionId);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" size="sm" disabled={pending}>
            {pending ? <LoaderCircle className="animate-spin" /> : <Play />}
            Continue
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-80">
          {commands ? (
            <>
              <DropdownMenuItem onSelect={() => openTerminal(false)}>
                <SquareTerminal />
                Resume in a terminal
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openTerminal(true)}>
                <CopyPlus />
                Continue as a copy in a terminal
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => copyCommand(commands.resume, "resume")}>
                <Copy />
                Copy resume command
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => copyCommand(commands.fork, "continue as a copy")}>
                <Copy />
                Copy command to continue as a copy
              </DropdownMenuItem>
            </>
          ) : (
            <DropdownMenuLabel className="font-normal">
              {cannotResume} A handoff note still works.
            </DropdownMenuLabel>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href={handoffHref}>
              <FileText />
              Start fresh with a handoff note
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {(state.ok || state.error) && (
        <span role="status" className={cn("text-xs", state.error ? "text-destructive" : "text-muted-foreground")}>
          {state.error ?? state.ok}
        </span>
      )}
    </div>
  );
}
