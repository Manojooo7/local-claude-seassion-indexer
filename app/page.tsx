import { connection } from "next/server";
import { recentSessions, stats } from "@/lib/queries";
import { SessionList, when } from "@/components/ui";

export default async function Home() {
  await connection();
  const s = stats();
  return (
    <div className="mx-auto max-w-4xl p-8 space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">Recent sessions</h1>
        <p className="text-sm muted">
          {s.sessions} sessions in {s.projects} projects · last scan {s.lastIngest ? when(s.lastIngest.at) : "never"}
        </p>
      </header>
      <SessionList sessions={recentSessions(100)} />
    </div>
  );
}
