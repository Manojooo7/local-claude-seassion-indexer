import "server-only";
import { getSession, sessionOutline, blockTexts, sessionLogFiles } from "@/services/queries";
import { allTags, getMarks } from "@/services/marks";
import { sessionFiles } from "@/services/files";
import { findAgentResumeTarget } from "@/services/resume-target";
import { cannotResumeReason, resumeArgs, resumeCommand } from "@/lib/resume";
import { AGENTS, agentOf } from "@/lib/agents";
import { buildTurns, groupSidechains, paginate, pageOfTurn, turnOfBlock, optionsToShow, PAGE_SIZE, type OutlineRow } from "@/lib/turns";
import { duration } from "@/lib/format";
import { displayText } from "@/hooks/common/display";

/** The session page's URL options: shown block kinds, the page, and a turn or block to go to. */
export type SessionQuery = { thinking?: string; meta?: string; page?: string; at?: string; block?: string };

type HrefChanges = Partial<Record<"thinking" | "meta" | "page", string | null>>;

/** One block ready to show, with the output of its tool call when it is one. */
export type ShownBlock = { block: OutlineRow; text: string; result?: OutlineRow; resultText: string };
export type ShownTurn = { uuid: string; sidechain: boolean; blocks: ShownBlock[] };
export type TurnGroup = { sidechain: boolean; turns: ShownTurn[] };
export type Pager = { page: number; pages: number; first: number; last: number; total: number; earlierHref: string; laterHref: string };

/**
 * Everything the session page shows, or null when the session isn't in the index. Works out
 * turns and pages from the outline, then loads text only for the page shown.
 */
export function getSessionView(sessionId: string, query: SessionQuery) {
  const session = getSession(sessionId);
  if (!session) return null;

  const outline = sessionOutline(sessionId);
  const clean = displayText();
  const marks = getMarks(session.id);

  // A search result links to one block (?block=rowid). Make sure it is shown even if it is
  // thinking, a system message or a subagent message, which are hidden by default.
  const targetRowid = Number(query.block) || undefined;
  const target = targetRowid ? outline.find((r) => r.rowid === targetRowid) : undefined;
  const { showThinking, showMeta } = optionsToShow(target, {
    showThinking: query.thinking === "1",
    showMeta: query.meta === "1",
  });

  const { turns, resultFor } = buildTurns(outline, { showThinking, showMeta });
  const targetTurn = target ? turnOfBlock(turns, resultFor, target.rowid) : undefined;
  const requested =
    (targetTurn && Math.floor(turns.indexOf(targetTurn) / PAGE_SIZE) + 1) ||
    (query.at && pageOfTurn(turns, query.at)) ||
    Number(query.page) ||
    1;
  const view = paginate(turns, requested);

  const resultOf = (b: OutlineRow) => (b.kind === "tool_use" && b.tool_use_id ? resultFor.get(b.tool_use_id) : undefined);
  const ids = view.items.flatMap((t) => t.blocks.flatMap((b) => [b.rowid, ...(resultOf(b) ? [resultOf(b)!.rowid] : [])]));
  const texts = blockTexts(ids);
  const textOf = (r: OutlineRow) => texts.get(r.rowid) ?? "";

  const shown: ShownTurn[] = view.items.map((t) => ({
    uuid: t.uuid,
    sidechain: t.sidechain,
    blocks: t.blocks.map((b) => {
      const result = resultOf(b);
      return { block: b, text: textOf(b), result, resultText: result ? textOf(result) : "" };
    }),
  }));

  const href = (changes: HrefChanges) => {
    const state: Record<string, string | null> = {
      thinking: showThinking ? "1" : null,
      meta: showMeta ? "1" : null,
      page: view.page > 1 ? String(view.page) : null,
      ...changes,
    };
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(state)) if (v && !(k === "page" && v === "1")) next.set(k, v);
    const q = next.toString();
    return `/s/${sessionId}${q ? "?" + q : ""}`;
  };
  // Showing or hiding blocks changes how turns fall into pages, so toggles go back to page 1.
  const toggleHref = (key: "thinking" | "meta", on: boolean) => href({ [key]: on ? null : "1", page: null });
  // The export shows the same kinds of blocks as the page does now.
  const exportQuery = new URLSearchParams({ ...(showThinking && { thinking: "1" }), ...(showMeta && { meta: "1" }) }).toString();

  const resumeTarget = findAgentResumeTarget(session.agent, session.id, sessionLogFiles(session.id));
  const command = (fork: boolean) =>
    resumeCommand(session.project_cwd, resumeArgs(session.id, resumeTarget!, fork, session.agent), undefined, session.agent);

  const pager: Pager | null =
    view.pages > 1
      ? {
          page: view.page,
          pages: view.pages,
          first: view.start + 1,
          last: view.start + view.items.length,
          total: view.total,
          earlierHref: href({ page: String(view.page - 1) }),
          laterHref: href({ page: String(view.page + 1) }),
        }
      : null;

  return {
    session,
    agentLabel: AGENTS[agentOf(session.agent)].label,
    duration: duration(session.started_at, session.ended_at),
    marks,
    knownTags: allTags().map((t) => t.tag),
    files: sessionFiles(session.id),
    clean,
    show: { thinking: showThinking, meta: showMeta },
    toggleHrefs: { thinking: toggleHref("thinking", showThinking), meta: toggleHref("meta", showMeta) },
    exportHref: `/s/${session.id}/export${exportQuery ? "?" + exportQuery : ""}`,
    handoffHref: `/s/${session.id}/handoff`,
    commands: resumeTarget ? { resume: command(false), fork: command(true) } : null,
    cannotResume: cannotResumeReason(session.agent),
    targetRowid,
    pager,
    groups: groupSidechains(shown) as TurnGroup[],
    hasTurns: turns.length > 0,
  };
}

export type SessionView = NonNullable<ReturnType<typeof getSessionView>>;
