import { connection } from "next/server";
import type { SearchParams } from "@/lib/search-params";
import { SearchView } from "@/components/search/search-view";

export default async function SearchPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await connection();
  return <SearchView params={await searchParams} />;
}
