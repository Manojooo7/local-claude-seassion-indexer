import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { SessionRow } from "@/lib/queries";
import { MARK_START, MARK_END } from "@/lib/queries";

const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function when(ts: number | null): string {
  return ts ? dateFmt.format(new Date(ts)) : "—";
}

export function duration(a: number | null, b: number | null): string {
  if (!a || !b) return "";
  const m = Math.round((b - a) / 60000);
  if (m < 1) return "<1 min";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h} h ${m % 60} min` : `${Math.round(h / 24)} days`;
}

export function Markdown({ text }: { text: string }) {
  return (
    <div className="prose prose-sm prose-zinc dark:prose-invert max-w-none prose-pre:bg-zinc-900 prose-pre:text-zinc-100 prose-pre:text-xs prose-code:before:content-none prose-code:after:content-none break-words">
      {/* react-markdown never renders raw HTML from the text, so logs cannot inject markup. */}
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
    </div>
  );
}

/** Renders an FTS snippet, turning the private marker characters into <mark>. */
export function Snippet({ text }: { text: string }) {
  const parts: React.ReactNode[] = [];
  let rest = text;
  let i = 0;
  while (rest) {
    const s = rest.indexOf(MARK_START);
    if (s < 0) {
      parts.push(rest);
      break;
    }
    const e = rest.indexOf(MARK_END, s);
    parts.push(rest.slice(0, s));
    parts.push(<mark key={i++}>{rest.slice(s + 1, e < 0 ? undefined : e)}</mark>);
    rest = e < 0 ? "" : rest.slice(e + 1);
  }
  return <span className="whitespace-pre-wrap">{parts}</span>;
}

export function SessionList({ sessions, showProject = true }: { sessions: SessionRow[]; showProject?: boolean }) {
  if (!sessions.length) return <p className="muted">No sessions yet.</p>;
  return (
    <ul className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-800">
      {sessions.map((s) => (
        <li key={s.id}>
          <Link href={`/s/${s.id}`} className="block px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-900">
            <div className="font-medium line-clamp-1">{s.title || "Untitled session"}</div>
            <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs muted">
              {showProject && <span title={s.project_cwd}>📁 {s.project_name}</span>}
              {s.git_branch && s.git_branch !== "HEAD" && <span>⎇ {s.git_branch}</span>}
              <span>{when(s.ended_at)}</span>
              <span>{s.prompt_count} prompts</span>
              {duration(s.started_at, s.ended_at) && <span>{duration(s.started_at, s.ended_at)}</span>}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
