import { getSessionExport } from "@/hooks/session/session-export";

export const dynamic = "force-dynamic";

/** Downloads a session as Markdown, with secrets masked. */
export async function GET(request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const file = getSessionExport(sessionId, new URL(request.url).searchParams);
  if (!file) return new Response("That session is not in the index.", { status: 404 });

  return new Response(file.markdown, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file.fileName}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
