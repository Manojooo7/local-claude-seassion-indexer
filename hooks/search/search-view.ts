import "server-only";
import { search, listProjects, filteredSessions, hasFilter, toolNames, agentCounts, type SessionFilter } from "@/services/queries";
import { allTags } from "@/services/marks";
import { parseSearch, extraFilterCount, type SearchParams } from "@/lib/search-params";
import { AGENTS, agentOf } from "@/lib/agents";
import { plural } from "@/lib/format";
import { displayText } from "@/hooks/common/display";

const KIND: Record<string, string> = {
  prompt: "Your prompt",
  thinking: "Thinking",
  tool_use: "Tool call",
  tool_result: "Tool output",
};

/** What a search hit is: a prompt, a reply (named after the tool that wrote it), a tool call… */
export const hitKindLabel = (kind: string, agent: string) => (kind === "text" ? AGENTS[agentOf(agent)].assistant : (KIND[kind] ?? kind));

/**
 * The search page. With words, the matching blocks; with no words but a filter on, the
 * sessions that match the filters; with neither, just the form.
 */
export function getSearchView(params: SearchParams) {
  const current = parseSearch(params);
  const filter: SessionFilter = {
    projectId: current.projectId || undefined,
    agent: current.agent || undefined,
    tool: current.tool || undefined,
    file: current.file || undefined,
    since: current.sinceMs,
    starred: current.starred,
    tag: current.tag || undefined,
  };
  const query = current.q;
  const activeFilters = extraFilterCount(current);
  const hits = query ? search(query, { ...filter, includeTools: current.includeTools }) : [];
  const sessions = !query && hasFilter(filter) ? filteredSessions(filter) : null;

  return {
    current,
    activeFilters,
    hits,
    // search() stops at 100 hits and filteredSessions() at 200 sessions.
    hitsSummary: hits.length === 100 ? "Top 100 matches" : `${hits.length} ${hits.length === 1 ? "match" : "matches"}`,
    noHitsHint:
      activeFilters > 0
        ? "Try fewer words, or turn a filter off."
        : current.includeTools
          ? "Try fewer or shorter words."
          : "Try fewer words, or turn on tool output.",
    sessions,
    sessionsSummary: sessions && (sessions.length === 200 ? "The 200 most recent sessions" : plural(sessions.length, "session")),
    options: {
      projects: listProjects().map(({ id, name }) => ({ id, name })),
      tools: toolNames(),
      agents: agentCounts(),
      tags: allTags().map((t) => t.tag),
    },
    clean: displayText(),
  };
}

export type SearchView = ReturnType<typeof getSearchView>;
