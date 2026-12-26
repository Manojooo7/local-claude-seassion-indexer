import { connection } from "next/server";
import type { SessionQuery } from "@/hooks/session/session-view";
import { SessionView } from "@/components/session/session-view";

export default async function SessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<SessionQuery>;
}) {
  await connection();
  const { sessionId } = await params;
  return <SessionView sessionId={sessionId} query={await searchParams} />;
}
