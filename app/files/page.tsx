import { connection } from "next/server";
import type { FilesParams } from "@/hooks/files/files-view";
import { FilesView } from "@/components/files/files-view";

export default async function FilesPage({ searchParams }: { searchParams: Promise<FilesParams> }) {
  await connection();
  return <FilesView params={await searchParams} />;
}
