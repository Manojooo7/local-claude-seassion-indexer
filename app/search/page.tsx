import { connection } from "next/server";
import { search, listProjects } from "@/lib/queries";
import { readConfig } from "@/lib/config";
import { redact } from "@/lib/redact";
import { Snippet, when } from "@/components/ui";

const KIND: Record<string, string> = {
  prompt: "your prompt",
  text: "Claude's reply",
  thinking: "thinking",
  tool_use: "tool call",
  tool_result: "tool output",
};

type Search = { q?: string; project?: string; tools?: string };

export default async function SearchPage({ searchParams }: { searchParams: Promise<Search> }) {
  await connection();
  const { q = "", project = "", tools } = await searchParams;
  const includeTools = tools === "1";
  const hits = q.trim() ? search(q, { projectId: project || undefined, includeTools }) : [];
  const projects = listProjects();
  const clean = readConfig().redactSecrets ? redact : (t: string) => t;

  return (
    <div className="mx-auto max-w-4xl p-8 space-y-6">
      <form className="flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={q} autoFocus placeholder="Search prompts and replies…" className="input flex-1 min-w-60" />
        <select name="project" defaultValue={project} className="input w-auto" aria-label="Project">
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" name="tools" value="1" defaultChecked={includeTools} /> include tool output
        </label>
        <button className="btn">Search</button>
      </form>
      <p className="text-xs muted">
        Words are matched in any order. End a word with * for prefix matches, e.g. <code>migrat*</code>.
      </p>

      {q.trim() && <p className="text-sm muted">{hits.length === 100 ? "Top 100 matches" : `${hits.length} matches`}</p>}
      <ul className="space-y-3">
        {hits.map((h) => (
          <li key={h.block} className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
            {/* A plain link (full page load) so the browser highlights the #b- target; in-app
                navigation scrolls to it but does not apply :target styles. */}
            <a href={`/s/${h.id}?block=${h.block}#b-${h.block}`} className="font-medium hover:underline">
              {h.title || "Untitled session"}
            </a>
            <div className="mb-2 text-xs muted">
              📁 {h.project_name} · {when(h.ts)} · {KIND[h.kind] ?? h.kind}
            </div>
            <div className="text-sm">
              <Snippet text={clean(h.snippet)} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
