import "server-only";
import { getSession, handoffRows } from "@/services/queries";
import { buildHandoff } from "@/lib/handoff";

/** The handoff note for a session, or null when it isn't in the index. Always masked. */
export function getHandoffView(sessionId: string) {
  const session = getSession(sessionId);
  if (!session) return null;
  return { session, note: buildHandoff(session, handoffRows(sessionId)) };
}
