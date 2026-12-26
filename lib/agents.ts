// The coding tools whose session logs the app can read. Pure, so client components can use it.

export const AGENTS = {
  claude: { label: "Claude Code", assistant: "Claude", bin: "claude" },
  codex: { label: "Codex", assistant: "Codex", bin: "codex" },
} as const;

export type AgentId = keyof typeof AGENTS;
export const AGENT_IDS = Object.keys(AGENTS) as AgentId[];

export const isAgent = (v: unknown): v is AgentId => typeof v === "string" && Object.hasOwn(AGENTS, v);

/** A stored value read as an agent. Anything else, such as a source saved before Codex support, is Claude Code. */
export const agentOf = (v: unknown): AgentId => (isAgent(v) ? v : "claude");

export const agentLabel = (v: unknown): string => AGENTS[agentOf(v)].label;
