import { getSession, exportRows } from "@/lib/queries";
import { buildExport, exportFileName } from "@/lib/export";
import { getMarks } from "@/lib/marks";

export const dynamic = "force-dynamic";

/**
 * Downloads a session as Markdown. ?thinking=1 and ?meta=1 match the session page's toggles,
 * and ?tools=0 leaves tool calls out. Secrets are always masked.
 */
export async function GET(request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const session = getSession(sessionId);
  if (!session) return new Response("That session is not in the index.", { status: 404 });

  const q = new URL(request.url).searchParams;
  const { tags, note } = getMarks(session.id);
  const md = buildExport({ ...session, tags, note }, exportRows(session.id), {
    showThinking: q.get("thinking") === "1",
    showMeta: q.get("meta") === "1",
    tools: q.get("tools") !== "0",
  });
  return new Response(md, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFileName(session)}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
