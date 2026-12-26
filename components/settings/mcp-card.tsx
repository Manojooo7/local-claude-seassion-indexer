import type { SettingsView } from "@/hooks/settings/settings-view";
import { CopyButton } from "@/components/common/copy-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** The commands that add Sessiondex to Claude Code and Codex as a local MCP server. */
export function McpCard({ commands }: { commands: SettingsView["mcpCommands"] }) {
  return (
    <Card id="mcp">
      <CardHeader>
        <CardTitle>Let Claude search your history</CardTitle>
        <CardDescription>
          Add Sessiondex to Claude Code as a local MCP server, and Claude can look up earlier sessions while it works: how a bug
          was fixed, why a choice was made, a command that worked. It reads this index and never changes it. Secrets are always
          masked in what it returns, but whatever Claude reads becomes part of that conversation.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {commands.map(({ tool, label, command }) => (
          <div key={tool} className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium">{label}</p>
              <CopyButton text={command} label="Copy command" />
            </div>
            <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 font-mono text-xs leading-5" data-testid={`mcp-${tool}`}>
              {command}
            </pre>
          </div>
        ))}
        <p className="text-sm text-muted-foreground">
          Run the command once in a terminal, then start a new session. Results are as fresh as the last scan, so keep Sessiondex
          running or rescan now and then. To remove it: <code className="font-mono text-xs">claude mcp remove sessiondex</code>.
        </p>
      </CardContent>
    </Card>
  );
}
