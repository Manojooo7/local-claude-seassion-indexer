import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getSession, sessionMessages, type MessageRow } from "@/lib/queries";
import { readConfig } from "@/lib/config";
import { redact } from "@/lib/redact";
import { toolLabel } from "@/lib/parser";
import { Markdown, when, duration } from "@/components/ui";
import { CopyButton } from "@/components/client";

type Search = { thinking?: string; meta?: string };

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

  const showThinking = sp.thinking === "1";
  const showMeta = sp.meta === "1";
  const clean = readConfig().redactSecrets ? redact : (t: string) => t;

  const rows = sessionMessages(sessionId);
  // Tool results arrive in the next user turn; show each one inside its tool call.
  const results = new Map<string, MessageRow>();
  for (const r of rows) if (r.kind === "tool_result" && r.tool_use_id) results.set(r.tool_use_id, r);
  const usedResults = new Set<string>();
  for (const r of rows) if (r.kind === "tool_use" && r.tool_use_id && results.has(r.tool_use_id)) usedResults.add(r.tool_use_id);

  // Group blocks into turns (one Claude Code message = one uuid).
  const turns: { uuid: string; role: string; sidechain: boolean; ts: number | null; blocks: MessageRow[] }[] = [];
  for (const r of rows) {
    if (r.kind === "tool_result" && r.tool_use_id && usedResults.has(r.tool_use_id)) continue;
    if (r.kind === "thinking" && !showThinking) continue;
    if ((r.kind === "meta" || r.is_sidechain) && !showMeta) continue;
    const last = turns[turns.length - 1];
    if (last && last.uuid === r.uuid) last.blocks.push(r);
    else turns.push({ uuid: r.uuid, role: r.role, sidechain: !!r.is_sidechain, ts: r.ts, blocks: [r] });
  }

  const toggle = (key: keyof Search, on: boolean) => {
    const next = new URLSearchParams();
    if (key === "thinking" ? !on : showThinking) next.set("thinking", "1");
    if (key === "meta" ? !on : showMeta) next.set("meta", "1");
    const q = next.toString();
    return `/s/${sessionId}${q ? "?" + q : ""}`;
  };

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

      <div className="space-y-4">
        {turns.map((t) => (
          <section
            key={t.uuid}
            id={`m-${t.uuid}`}
            className={`turn space-y-2 ${t.sidechain ? "ml-6 border-l-2 border-violet-300 pl-4 dark:border-violet-700" : ""}`}
          >
            {t.blocks.map((b) => (
              <Block key={b.rowid} b={b} result={b.tool_use_id ? results.get(b.tool_use_id) : undefined} clean={clean} />
            ))}
          </section>
        ))}
        {turns.length === 0 && <p className="muted">This session has no visible messages.</p>}
      </div>
    </div>
  );
}

function Block({ b, result, clean }: { b: MessageRow; result?: MessageRow; clean: (t: string) => string }) {
  switch (b.kind) {
    case "prompt":
      return (
        <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-zinc-100 px-4 py-3 dark:bg-zinc-800">
          <div className="mb-1 text-[11px] uppercase tracking-wide muted">You · {when(b.ts)}</div>
          <Markdown text={clean(b.text)} />
        </div>
      );
    case "text":
      return (
        <div className="px-1">
          <Markdown text={clean(b.text)} />
        </div>
      );
    case "thinking":
      return (
        <details className="rounded-md border border-dashed border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700">
          <summary className="muted">Thinking</summary>
          <div className="mt-2 whitespace-pre-wrap text-sm muted">{clean(b.text)}</div>
        </details>
      );
    case "tool_use":
      return (
        <details className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-sm dark:border-zinc-800 dark:bg-zinc-900">
          <summary className="font-mono text-xs">
            {toolLabel(b.tool_name ?? "tool", b.text)}
            {result?.is_error ? <span className="ml-2 text-red-600 dark:text-red-400">error</span> : null}
          </summary>
          <pre className="mt-2 max-h-96 overflow-auto rounded bg-zinc-900 p-3 text-xs text-zinc-100">{clean(b.text)}</pre>
          {result && (
            <>
              <div className="mt-2 text-[11px] uppercase tracking-wide muted">Result</div>
              <pre className="mt-1 max-h-96 overflow-auto whitespace-pre-wrap rounded bg-zinc-900 p-3 text-xs text-zinc-100">
                {clean(result.text) || "(empty)"}
              </pre>
            </>
          )}
        </details>
      );
    case "tool_result":
      return (
        <details className="rounded-md border border-zinc-200 px-3 py-1.5 text-sm dark:border-zinc-800">
          <summary className="font-mono text-xs muted">Tool result</summary>
          <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap text-xs">{clean(b.text)}</pre>
        </details>
      );
    default:
      return (
        <details className="text-xs muted">
          <summary>System message</summary>
          <pre className="mt-1 whitespace-pre-wrap">{clean(b.text)}</pre>
        </details>
      );
  }
}
