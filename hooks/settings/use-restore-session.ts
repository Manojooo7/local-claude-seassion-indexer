import { useMemo } from "react";
import { restoreSession } from "@/services/actions/sessions";

/** Lets scans index a deleted session again. */
export function useRestoreSession(sessionId: string) {
  return useMemo(() => restoreSession.bind(null, sessionId), [sessionId]);
}
