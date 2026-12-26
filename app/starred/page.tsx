import { connection } from "next/server";
import { StarredView } from "@/components/sessions/starred-view";

export default async function StarredPage() {
  await connection();
  return <StarredView />;
}
