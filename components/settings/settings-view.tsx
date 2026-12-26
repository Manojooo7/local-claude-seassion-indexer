import { CircleCheck } from "lucide-react";
import { getSettingsView } from "@/hooks/settings/settings-view";
import { plural } from "@/lib/format";
import { PageHeader } from "@/components/common/page-header";
import { FoldersCard } from "@/components/settings/folders-card";
import { RemovedFoldersCard } from "@/components/settings/removed-folders-card";
import { DeletedSessionsCard } from "@/components/settings/deleted-sessions-card";
import { PreferencesCard } from "@/components/settings/preferences-card";
import { McpCard } from "@/components/settings/mcp-card";
import { IndexCard } from "@/components/settings/index-card";

export function SettingsView({ forgot }: { forgot?: string }) {
  const view = getSettingsView({ forgot });
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 md:px-8">
      <PageHeader title="Settings" description="Everything here is stored on this computer." />
      {view.forgotCount !== null && (
        <p role="status" className="flex items-center gap-2 rounded-md border bg-muted/40 p-3 text-sm">
          <CircleCheck className="size-4 shrink-0 text-emerald-600 dark:text-emerald-500" aria-hidden />
          Deleted {plural(view.forgotCount, "session")} from the index. The folder&apos;s log files were not touched.
        </p>
      )}
      <FoldersCard folders={view.folders} />
      <RemovedFoldersCard removed={view.removed} />
      <DeletedSessionsCard deleted={view.deleted} />
      <PreferencesCard {...view.preferences} />
      <McpCard commands={view.mcpCommands} />
      <IndexCard index={view.index} />
    </div>
  );
}
