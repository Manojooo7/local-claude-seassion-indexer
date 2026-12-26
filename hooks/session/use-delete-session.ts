import { useCallback } from "react";
import { deleteSession } from "@/services/actions/sessions";

/** Deletes the session from the index. The server then sends the browser to its project. */
export function useDeleteSession(sessionId: string) {
  return useCallback(() => deleteSession(sessionId), [sessionId]);
}
