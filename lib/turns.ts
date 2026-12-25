/**
 * Groups a session's message blocks into the turns the session page shows,
 * and splits them into pages. Pure functions over rows, no database access,
 * so the page logic can be tested on its own.
 */

/** A message block without its text (the text is fetched only for the page being shown). */
export type OutlineRow = {
  rowid: number;
  uuid: string;
  role: string;
  kind: string;
  tool_name: string | null;
  tool_use_id: string | null;
  is_error: number;
  is_sidechain: number;
  ts: number | null;
};

export type Turn<R extends OutlineRow = OutlineRow> = {
  uuid: string;
  role: string;
  sidechain: boolean;
  ts: number | null;
  blocks: R[];
};

export type TurnOptions = { showThinking: boolean; showMeta: boolean };

export function buildTurns<R extends OutlineRow>(rows: R[], opts: TurnOptions) {
  // Tool results arrive in the next user turn; show each one inside its tool call.
  const toolUses = new Set<string>();
  for (const r of rows) if (r.kind === "tool_use" && r.tool_use_id) toolUses.add(r.tool_use_id);
  const resultFor = new Map<string, R>();
  for (const r of rows) {
    if (r.kind === "tool_result" && r.tool_use_id && toolUses.has(r.tool_use_id)) resultFor.set(r.tool_use_id, r);
  }

  // Group blocks into turns (one Claude Code message = one uuid).
  const turns: Turn<R>[] = [];
  for (const r of rows) {
    if (r.kind === "tool_result" && r.tool_use_id && resultFor.get(r.tool_use_id) === r) continue;
    if (r.kind === "thinking" && !opts.showThinking) continue;
    if ((r.kind === "meta" || r.is_sidechain) && !opts.showMeta) continue;
    const last = turns[turns.length - 1];
    if (last && last.uuid === r.uuid) last.blocks.push(r);
    else turns.push({ uuid: r.uuid, role: r.role, sidechain: !!r.is_sidechain, ts: r.ts, blocks: [r] });
  }
  return { turns, resultFor };
}

/**
 * The turn that shows a block. A tool result is shown inside its tool call's turn,
 * so it is found through the tool call. Undefined if the block is hidden.
 */
export function turnOfBlock<R extends OutlineRow>(
  turns: Turn<R>[],
  resultFor: Map<string, R>,
  rowid: number
): Turn<R> | undefined {
  for (const t of turns) {
    for (const b of t.blocks) {
      if (b.rowid === rowid) return t;
      if (b.kind === "tool_use" && b.tool_use_id && resultFor.get(b.tool_use_id)?.rowid === rowid) return t;
    }
  }
  return undefined;
}

/** Display options needed so this block is not hidden. */
export function optionsToShow(row: OutlineRow | undefined, opts: TurnOptions): TurnOptions {
  if (!row) return opts;
  return {
    showThinking: opts.showThinking || row.kind === "thinking",
    showMeta: opts.showMeta || row.kind === "meta" || !!row.is_sidechain,
  };
}

/** Runs of consecutive subagent turns, so the page can frame each run once. */
export function groupSidechains<T extends { sidechain: boolean }>(turns: T[]): { sidechain: boolean; turns: T[] }[] {
  const groups: { sidechain: boolean; turns: T[] }[] = [];
  for (const t of turns) {
    const last = groups[groups.length - 1];
    if (last && last.sidechain === t.sidechain) last.turns.push(t);
    else groups.push({ sidechain: t.sidechain, turns: [t] });
  }
  return groups;
}

export const PAGE_SIZE = 150;

/** 1-based page number of the turn with this uuid, or undefined if no shown turn has it. */
export function pageOfTurn(turns: Turn[], uuid: string, size = PAGE_SIZE): number | undefined {
  const i = turns.findIndex((t) => t.uuid === uuid);
  return i < 0 ? undefined : Math.floor(i / size) + 1;
}

export function paginate<T>(items: T[], page: number, size = PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  const start = (current - 1) * size;
  return { items: items.slice(start, start + size), page: current, pages, start, total: items.length };
}
