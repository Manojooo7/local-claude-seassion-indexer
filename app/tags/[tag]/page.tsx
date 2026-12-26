import { connection } from "next/server";
import { TagView } from "@/components/sessions/tag-view";

export default async function TagPage({ params }: { params: Promise<{ tag: string }> }) {
  await connection();
  return <TagView segment={(await params).tag} />;
}
