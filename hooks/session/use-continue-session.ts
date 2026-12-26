import { useState, useTransition } from "react";
import { openInTerminal } from "@/services/actions/sessions";
import type { FormState } from "@/services/actions/form-state";

/** Resumes a session in a terminal, or continues it as a copy, or copies the command to do so. */
export function useContinueSession(sessionId: string) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<FormState>({});

  const openTerminal = (fork: boolean) =>
    start(async () => {
      setState({});
      setState(await openInTerminal(sessionId, fork));
    });

  const copyCommand = async (command: string, what: string) => {
    try {
      await navigator.clipboard.writeText(command);
      setState({ ok: `Copied the command to ${what}.` });
    } catch {
      setState({ error: "Could not copy to the clipboard." });
    }
  };

  return { pending, state, openTerminal, copyCommand };
}
