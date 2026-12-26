import { connection } from "next/server";
import { SettingsView } from "@/components/settings/settings-view";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ forgot?: string }> }) {
  await connection();
  const { forgot } = await searchParams;
  return <SettingsView forgot={forgot} />;
}
