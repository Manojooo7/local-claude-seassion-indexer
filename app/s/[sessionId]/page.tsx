import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  Bot,
  Brain,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Download,
  FolderClosed,
  GitBranch,
  MessageSquare,
  Timer,
  Trash2,
} from "lucide-react";
import { getSession, sessionOutline, blockTexts, sessionLogFiles } from "@/lib/queries";
import { cannotResumeReason, findAgentResumeTarget, resumeArgs, resumeCommand } from "@/lib/resume";
import { AGENTS, agentOf } from "@/lib/agents";
import { AgentBadge } from "@/components/agent-badge";
import {
  buildTurns,
  groupSidechains,
  paginate,
  pageOfTurn,
  turnOfBlock,
  optionsToShow,
  PAGE_SIZE,
  type OutlineRow,
} from "@/lib/turns";
import { readConfig } from "@/lib/config";
import { redact } from "@/lib/redact";
import { duration, plural, when } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Block } from "@/components/session-blocks";
import { ContinueMenu } from "@/components/continue-menu";
import { ConfirmAction } from "@/components/confirm-action";
import { StarButton, SessionNotes } from "@/components/session-marks";
import { addTags, deleteSession, openInTerminal, removeTag, saveNote, setStar } from "@/app/actions";
import { allTags, getMarks } from "@/lib/marks";
import { sessionFiles } from "@/lib/files";
import { SessionFiles } from "@/components/session-files";
import { Button } from "@/components/ui/button";

type Search = { thinking?: string; meta?: string; page?: string; at?: string; block?: string };

export default async function SessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<Search>;
}) {
  await connection();
  const { sessionId } = await params;
  const sp = await searchParams;
  const session = getSession(sessionId);
  if (!session) notFound();

  const marks = getMarks(session.id);
  const clean = readConfig().redactSecrets ? redact : (t: string) => t;
  const outline = sessionOutline(sessionId);
  const agent = AGENTS[agentOf(session.agent)];
  const resumeTarget = findAgentResumeTarget(session.agent, session.id, sessionLogFiles(session.id));
  const command = (fork: boolean) =>
    resumeCommand(session.project_cwd, resumeArgs(session.id, resumeTarget!, fork, session.agent), undefined, session.agent);
  const commands = resumeTarget && { resume: command(false), fork: command(true) };

  // A search result links to one block (?block=rowid). Make sure it is shown even if it is
  // thinking, a system message or a subagent message, which are hidden by default.
  const targetRowid = Number(sp.block) || undefined;
  const target = targetRowid ? outline.find((r) => r.rowid === targetRowid) : undefined;
  const { showThinking, showMeta } = optionsToShow(target, {
    showThinking: sp.thinking === "1",
    showMeta: sp.meta === "1",
  });

  // Work out turns and pages from the outline, then load text only for the page shown.
  const { turns, resultFor } = buildTurns(outline, { showThinking, showMeta });
  const targetTurn = target ? turnOfBlock(turns, resultFor, target.rowid) : undefined;
  const requested =
    (targetTurn && Math.floor(turns.indexOf(targetTurn) / PAGE_SIZE) + 1) ||
    (sp.at && pageOfTurn(turns, sp.at)) ||
    Number(sp.page) ||
    1;
  const view = paginate(turns, requested);
  const ids: number[] = [];
  for (const t of view.items) {
    for (const b of t.blocks) {
      ids.push(b.rowid);
      const r = b.tool_use_id ? resultFor.get(b.tool_use_id) : undefined;
      if (r && b.kind === "tool_use") ids.push(r.rowid);
    }
  }
  const texts = blockTexts(ids);
  const textOf = (r: OutlineRow) => texts.get(r.rowid) ?? "";

  const href = (changes: Partial<Record<"thinking" | "meta" | "page", string | null>>) => {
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
  const toggle = (key: "thinking" | "meta", on: boolean) => href({ [key]: on ? null : "1", page: null });
  // The export shows the same kinds of blocks as the page does now.
  const exportQuery = new URLSearchParams({ ...(showThinking && { thinking: "1" }), ...(showMeta && { meta: "1" }) }).toString();
  const exportHref = `/s/${session.id}/export${exportQuery ? "?" + exportQuery : ""}`;

  const pager =
    view.pages > 1 ? (
      <nav className="flex items-center justify-between gap-2 py-4" aria-label="Pages">
        <Button asChild={view.page > 1} variant="outline" size="sm" disabled={view.page <= 1}>
          {view.page > 1 ? (
            <Link href={href({ page: String(view.page - 1) })}>
              <ChevronLeft /> Earlier
            </Link>
          ) : (
            <span>
              <ChevronLeft /> Earlier
            </span>
          )}
        </Button>
        <span className="text-xs tabular-nums text-muted-foreground">
          Turns {view.start + 1}–{view.start + view.items.length} of {view.total} · page {view.page} of {view.pages}
        </span>
        <Button asChild={view.page < view.pages} variant="outline" size="sm" disabled={view.page >= view.pages}>
          {view.page < view.pages ? (
            <Link href={href({ page: String(view.page + 1) })}>
              Later <ChevronRight />
            </Link>
          ) : (
            <span>
              Later <ChevronRight />
            </span>
          )}
        </Button>
      </nav>
    ) : null;

  const renderTurn = (t: (typeof view.items)[number]) => (
    <section key={t.uuid} id={`m-${t.uuid}`} className="turn space-y-2">
      {t.blocks.map((b) => {
        const result = b.kind === "tool_use" && b.tool_use_id ? resultFor.get(b.tool_use_id) : undefined;
        return (
          <Block
            key={b.rowid}
            b={b}
            text={textOf(b)}
            result={result}
            resultText={result ? textOf(result) : ""}
            target={targetRowid}
            sidechain={t.sidechain}
            clean={clean}
          />
        );
      })}
    </section>
  );

  const d = duration(session.started_at, session.ended_at);
  const meta = "inline-flex items-center gap-1.5 [&_svg]:size-3.5";

  return (
    <div className="mx-auto max-w-4xl px-4 md:px-8">
      <header className="sticky top-14 z-10 -mx-4 border-b bg-background/95 px-4 pt-6 pb-4 backdrop-blur md:top-0 md:-mx-8 md:px-8">
        <nav className="flex items-center gap-1 text-xs text-muted-foreground" aria-label="Breadcrumb">
          <Link href={`/p/${session.project_id}`} className="inline-flex items-center gap-1.5 hover:text-foreground">
            <FolderClosed className="size-3.5" />
            {session.project_name}
          </Link>
          <ChevronRight className="size-3.5" />
          <span>Session</span>
        </nav>
        <div className="mt-2 flex items-start gap-1">
          <h1 className="text-xl font-semibold tracking-tight">{session.title || "Untitled session"}</h1>
          <StarButton starred={marks.starred} save={setStar.bind(null, session.id)} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
          <AgentBadge agent={session.agent} />
          <span className={meta}>
            <CalendarClock />
            {when(session.started_at)}
          </span>
          {d && (
            <span className={meta}>
              <Timer />
              {d}
            </span>
          )}
          {session.git_branch && session.git_branch !== "HEAD" && (
            <span className={meta}>
              <GitBranch />
              {session.git_branch}
            </span>
          )}
          <span className={meta}>
            <MessageSquare />
            {plural(session.prompt_count, "prompt")}
          </span>
          <span className="flex-1" />
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant={showThinking ? "secondary" : "outline"} size="sm">
              <Link href={toggle("thinking", showThinking)} aria-pressed={showThinking}>
                <Brain />
                Thinking
              </Link>
            </Button>
            <Button asChild variant={showMeta ? "secondary" : "outline"} size="sm">
              <Link href={toggle("meta", showMeta)} aria-pressed={showMeta}>
                <Bot />
                System & subagents
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              {/* A plain link: the export is a file download, not a page to prefetch. */}
              <a href={exportHref} download title="Download this session as Markdown, with secrets masked">
                <Download />
                Export
              </a>
            </Button>
            <ContinueMenu
              commands={commands}
              open={openInTerminal.bind(null, session.id)}
              handoffHref={`/s/${session.id}/handoff`}
              cannotResume={cannotResumeReason(session.agent)}
            />
            <ConfirmAction
              action={deleteSession.bind(null, session.id)}
              title="Delete this session from the index?"
              confirmLabel="Delete session"
              className="text-muted-foreground hover:text-destructive"
              description={
                <>
                  <p>
                    Its messages and subagent messages are removed from search and from this app. The original .jsonl log
                    is not touched, and {agent.label} can still resume it.
                  </p>
                  <p>
                    Scans will not add it back while the log exists. You can restore it under Settings → Deleted
                    sessions.
                  </p>
                </>
              }
            >
              <Trash2 />
              Delete
            </ConfirmAction>
          </div>
        </div>
      </header>

      <div className="space-y-3 pt-4">
        <SessionNotes
          tags={marks.tags}
          note={marks.note}
          knownTags={allTags().map((t) => t.tag)}
          addTags={addTags.bind(null, session.id)}
          removeTag={removeTag.bind(null, session.id)}
          saveNote={saveNote.bind(null, session.id)}
        />
        <SessionFiles files={sessionFiles(session.id)} clean={clean} />
      </div>
      {pager}
      <div className={cn("space-y-4", !pager && "pt-6")}>
        {groupSidechains(view.items).map((g) =>
          g.sidechain ? (
            <div key={g.turns[0].uuid} className="ml-4 space-y-4 border-l-2 pl-4" data-sidechain>
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Bot className="size-3.5" />
                Subagent
              </div>
              {g.turns.map(renderTurn)}
            </div>
          ) : (
            g.turns.map(renderTurn)
          )
        )}
        {turns.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">This session has no visible messages.</p>}
      </div>
      <div className="pb-10">{pager}</div>
    </div>
  );
}
