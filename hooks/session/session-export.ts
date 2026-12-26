import "server-only";
import { getSession, exportRows } from "@/services/queries";
import { getMarks } from "@/services/marks";
import { buildExport, exportFileName } from "@/lib/export";

/**
 * A session as a Markdown file, or null when it isn't in the index. ?thinking=1 and ?meta=1
 * match the session page's toggles, and ?tools=0 leaves tool calls out. Secrets are always masked.
 */
export function getSessionExport(sessionId: string, query: URLSearchParams): { fileName: string; markdown: string } | null {
  const session = getSession(sessionId);
  if (!session) return null;
  const { tags, note } = getMarks(session.id);
  const markdown = buildExport({ ...session, tags, note }, exportRows(session.id), {
    showThinking: query.get("thinking") === "1",
    showMeta: query.get("meta") === "1",
    tools: query.get("tools") !== "0",
  });
  return { fileName: exportFileName(session), markdown };
}
