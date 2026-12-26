import { connection } from "next/server";
import type { StatsParams } from "@/hooks/stats/stats-view";
import { StatsView } from "@/components/stats/stats-view";

export default async function StatsPage({ searchParams }: { searchParams: Promise<StatsParams> }) {
  await connection();
  return <StatsView params={await searchParams} />;
}
