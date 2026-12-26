import { connection } from "next/server";
import { RecentSessionsView } from "@/components/sessions/recent-sessions-view";

export default async function Home({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  await connection();
  const { deleted } = await searchParams;
  return <RecentSessionsView deleted={!!deleted} />;
}
