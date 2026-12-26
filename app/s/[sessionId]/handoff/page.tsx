import { connection } from "next/server";
import { HandoffView } from "@/components/session/handoff-view";

export default async function HandoffPage({ params }: { params: Promise<{ sessionId: string }> }) {
  await connection();
  const { sessionId } = await params;
  return <HandoffView sessionId={sessionId} />;
}
