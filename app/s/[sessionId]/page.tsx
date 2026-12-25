import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getSession, sessionOutline, blockTexts } from "@/lib/queries";
import { buildTurns, paginate, pageOfTurn, turnOfBlock, optionsToShow, PAGE_SIZE, type OutlineRow } from "@/lib/turns";
import { readConfig } from "@/lib/config";
import { redact } from "@/lib/redact";
import { toolLabel } from "@/lib/parser";
import { Markdown, when, duration } from "@/components/ui";
import { CopyButton } from "@/components/client";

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

  const clean = readConfig().redactSecrets ? redact : (t: string) => t;
  const outline = sessionOutline(sessionId);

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

  const pager =
    view.pages > 1 ? (
      <nav className="flex items-center justify-between py-3 text-xs muted" aria-label="Pages">
        {view.page > 1 ? (
          <Link className="btn-ghost" href={href({ page: String(view.page - 1) })}>
            ← Earlier
          </Link>
        ) : (
          <span />
        )}
        <span>
          Turns {view.start + 1}–{view.start + view.items.length} of {view.total} · page {view.page} of {view.pages}
        </span>
        {view.page < view.pages ? (
          <Link className="btn-ghost" href={href({ page: String(view.page + 1) })}>
            Later →
          </Link>
        ) : (
          <span />
        )}
      </nav>
    ) : null;

  return (
    <div className="mx-auto max-w-4xl p-8">
      <header className="sticky top-0 z-10 -mx-8 mb-6 border-b border-zinc-200 bg-white/90 px-8 py-4 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
        <Link href={`/p/${session.project_id}`} className="text-xs muted hover:underline">
          📁 {session.project_name}
        </Link>
        <h1 className="text-xl font-semibold">{session.title || "Untitled session"}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs muted">
          <span>{when(session.started_at)}</span>
          {duration(session.started_at, session.ended_at) && <span>{duration(session.started_at, session.ended_at)}</span>}
          {session.git_branch && session.git_branch !== "HEAD" && <span>⎇ {session.git_branch}</span>}
          <span>{session.prompt_count} prompts</span>
          <span className="flex-1" />
          <Link className="btn-ghost" href={toggle("thinking", showThinking)}>
            {showThinking ? "Hide" : "Show"} thinking
          </Link>
          <Link className="btn-ghost" href={toggle("meta", showMeta)}>
            {showMeta ? "Hide" : "Show"} system & subagents
          </Link>
          <CopyButton
            label="Copy resume command"
            text={`cd ${JSON.stringify(session.project_cwd.replace(/^\?/, ""))} && claude --resume ${session.id}`}
          />
        </div>
      </header>

      {pager}
      <div className="space-y-4">
        {view.items.map((t) => (
          <section
            key={t.uuid}
            id={`m-${t.uuid}`}
            className={`turn space-y-2 ${t.sidechain ? "ml-6 border-l-2 border-violet-300 pl-4 dark:border-violet-700" : ""}`}
          >
            {t.blocks.map((b) => (
              <Block
                key={b.rowid}
                b={b}
                text={textOf(b)}
                result={b.kind === "tool_use" && b.tool_use_id ? resultFor.get(b.tool_use_id) : undefined}
                resultText={b.kind === "tool_use" && b.tool_use_id && resultFor.get(b.tool_use_id) ? textOf(resultFor.get(b.tool_use_id)!) : ""}
                target={targetRowid}
                clean={clean}
              />
            ))}
          </section>
        ))}
        {turns.length === 0 && <p className="muted">This session has no visible messages.</p>}
      </div>
      {pager}
    </div>
  );
}

function Block({
  b,
  text,
  result,
  resultText,
  target,
  clean,
}: {
  b: OutlineRow;
  text: string;
  result?: OutlineRow;
  resultText: string;
  target?: number;
  clean: (t: string) => string;
}) {
  const id = `b-${b.rowid}`;
  switch (b.kind) {
    case "prompt":
      return (
        <div id={id} className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-zinc-100 px-4 py-3 dark:bg-zinc-800">
          <div className="mb-1 text-[11px] uppercase tracking-wide muted">You · {when(b.ts)}</div>
          <Markdown text={clean(text)} />
        </div>
      );
    case "text":
      return (
        <div id={id} className="px-1">
          <Markdown text={clean(text)} />
        </div>
      );
    case "thinking":
      return (
        <details id={id} open={target === b.rowid} className="rounded-md border border-dashed border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700">
          <summary className="muted">Thinking</summary>
          <div className="mt-2 whitespace-pre-wrap text-sm muted">{clean(text)}</div>
        </details>
      );
    case "tool_use":
      return (
        <details
          id={id}
          open={target !== undefined && (target === b.rowid || target === result?.rowid)}
          className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm dark:border-zinc-800 dark:bg-zinc-900">
          <summary className="font-mono text-xs">
            {toolLabel(b.tool_name ?? "tool", text)}
            {result?.is_error ? <span className="ml-2 text-red-600 dark:text-red-400">error</span> : null}
          </summary>
          <pre className="mt-2 max-h-96 overflow-auto rounded bg-zinc-900 p-3 text-xs text-zinc-100">{clean(text)}</pre>
          {result && (
            <>
              <div className="mt-2 text-[11px] uppercase tracking-wide muted">Result</div>
              <pre
                id={result ? `b-${result.rowid}` : undefined}
                className="mt-1 max-h-96 overflow-auto whitespace-pre-wrap rounded bg-zinc-900 p-3 text-xs text-zinc-100">
                {clean(resultText) || "(empty)"}
              </pre>
            </>
          )}
        </details>
      );
    case "tool_result":
      return (
        <details id={id} open={target === b.rowid} className="rounded-md border border-zinc-200 px-3 py-1.5 text-sm dark:border-zinc-800">
          <summary className="font-mono text-xs muted">Tool result</summary>
          <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap text-xs">{clean(text)}</pre>
        </details>
      );
    default:
      return (
        <details id={id} open={target === b.rowid} className="text-xs muted">
          <summary>System message</summary>
          <pre className="mt-1 whitespace-pre-wrap">{clean(text)}</pre>
        </details>
      );
  }
}
