import { AGENTS, agentOf } from "@/lib/agents";
import { cn } from "@/lib/utils";

/**
 * Names the tool that wrote a session. Claude Code sessions get none: they were the only
 * kind before Codex support, and most lists are mostly Claude Code, so only the other tools
 * are marked.
 */
export function AgentBadge({ agent, className }: { agent: string; className?: string }) {
  const id = agentOf(agent);
  if (id === "claude") return null;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded border bg-secondary px-1.5 text-[11px] leading-4 font-medium text-secondary-foreground",
        className
      )}
      data-testid="agent-badge"
    >
      {AGENTS[id].label}
    </span>
  );
}
