// Reads the search page's URL into filters. Kept apart from the page so it can be tested.
import { isAgent } from "./agents";

export const SINCE_OPTIONS = [
  { value: "1d", label: "Last 24 hours", days: 1 },
  { value: "7d", label: "Last 7 days", days: 7 },
  { value: "30d", label: "Last 30 days", days: 30 },
  { value: "90d", label: "Last 90 days", days: 90 },
  { value: "1y", label: "Last year", days: 365 },
] as const;

export type SearchParams = {
  q?: string;
  project?: string;
  app?: string;
  tools?: string;
  tool?: string;
  file?: string;
  since?: string;
  starred?: string;
  tag?: string;
};

export type ParsedSearch = {
  q: string;
  includeTools: boolean;
  projectId: string;
  /** The coding tool that wrote the session (claude | codex), or "" for any. */
  agent: string;
  tool: string;
  file: string;
  /** One of SINCE_OPTIONS' values, or "" for any time. */
  since: string;
  starred: boolean;
  tag: string;
  /** Epoch ms for `since`, or undefined. */
  sinceMs?: number;
};

const ANY = (v: string | undefined) => (v && v !== "all" && v !== "any" ? v : "");

/** Unknown values (an old link, a typo) are ignored rather than matching nothing. */
export function parseSearch(p: SearchParams, now = Date.now()): ParsedSearch {
  const since = SINCE_OPTIONS.find((o) => o.value === p.since);
  return {
    q: (p.q ?? "").trim(),
    includeTools: p.tools === "1",
    projectId: ANY(p.project),
    agent: isAgent(p.app) ? p.app : "",
    tool: ANY(p.tool),
    file: (p.file ?? "").trim(),
    since: since?.value ?? "",
    starred: p.starred === "1",
    tag: ANY(p.tag),
    sinceMs: since ? now - since.days * 86_400_000 : undefined,
  };
}

/** How many of the extra filters (not the project or tool output switch) are on. */
export function extraFilterCount(s: ParsedSearch): number {
  return [s.agent, s.tool, s.file, s.since, s.starred, s.tag].filter(Boolean).length;
}

/** The search page with the extra filters off, keeping the words and the first-row choices. */
export function clearFiltersHref(s: ParsedSearch): string {
  const clear = new URLSearchParams();
  if (s.q) clear.set("q", s.q);
  if (s.projectId) clear.set("project", s.projectId);
  if (s.includeTools) clear.set("tools", "1");
  return `/search?${clear}`;
}
