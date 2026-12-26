import { Brain, ChevronRight, Info } from "lucide-react";
import type { OutlineRow } from "@/lib/turns";
import { toolLabel } from "@/lib/parser";
import { when } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Markdown } from "@/components/common/markdown";
import { toolIcon } from "@/components/common/tool-icon";
import { Badge } from "@/components/ui/badge";

/*
 * Collapsed blocks use native <details>: no JavaScript per block (sessions can have
 * thousands), and the browser's find-in-page opens them when a match is inside.
 */

const disclosure =
  "group rounded-lg border bg-card text-sm [&>summary]:flex [&>summary]:cursor-pointer [&>summary]:list-none [&>summary]:items-center [&>summary]:gap-2 [&>summary::-webkit-details-marker]:hidden";
const chevron = "size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90";
const pre = "max-h-96 overflow-auto rounded-md bg-code p-3 font-mono text-xs leading-relaxed text-code-foreground";

export type BlockProps = {
  b: OutlineRow;
  text: string;
  result?: OutlineRow;
  resultText: string;
  target?: number;
  /** Inside a subagent run, the "user" prompt is the task Claude handed to the subagent. */
  sidechain?: boolean;
  clean: (t: string) => string;
};

export function Block({ b, text, result, resultText, target, sidechain, clean }: BlockProps) {
  const id = `b-${b.rowid}`;
  switch (b.kind) {
    case "prompt":
      return (
        <div id={id} className="ml-auto max-w-[85%] rounded-xl rounded-br-sm bg-muted px-4 py-3" data-kind="prompt">
          <div className="mb-1 text-xs font-medium text-muted-foreground">
            {sidechain ? "Task from Claude" : "You"} <span className="font-normal">· {when(b.ts)}</span>
          </div>
          <Markdown text={clean(text)} />
        </div>
      );

    case "text":
      return (
        <div id={id} className="px-1" data-kind="text">
          <Markdown text={clean(text)} />
        </div>
      );

    case "thinking":
      return (
        <details id={id} open={target === b.rowid} className={cn(disclosure, "border-dashed bg-transparent")} data-kind="thinking">
          <summary className="px-3 py-2 text-muted-foreground">
            <ChevronRight className={chevron} />
            <Brain className="size-4" />
            Thinking
          </summary>
          <div className="border-t border-dashed px-3 py-3 text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
            {clean(text)}
          </div>
        </details>
      );

    case "tool_use": {
      const Icon = toolIcon(b.tool_name);
      const open = target !== undefined && (target === b.rowid || target === result?.rowid);
      return (
        <details id={id} open={open} className={disclosure} data-kind="tool_use">
          <summary className="px-3 py-2">
            <ChevronRight className={chevron} />
            <Icon className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate font-mono text-xs">{clean(toolLabel(b.tool_name ?? "tool", text))}</span>
            {result?.is_error ? <Badge variant="destructive">Error</Badge> : null}
            {!result && <span className="text-xs text-muted-foreground">no result</span>}
          </summary>
          <div className="space-y-3 border-t px-3 py-3">
            <section className="space-y-1.5">
              <div className="text-xs font-medium text-muted-foreground">Input</div>
              <pre className={pre}>{clean(text)}</pre>
            </section>
            {result && (
              <section className="space-y-1.5">
                <div className="text-xs font-medium text-muted-foreground">Result</div>
                <pre id={`b-${result.rowid}`} className={cn(pre, "whitespace-pre-wrap", result.is_error && "ring-1 ring-destructive/50")}>
                  {clean(resultText) || "(empty)"}
                </pre>
              </section>
            )}
          </div>
        </details>
      );
    }

    case "tool_result":
      return (
        <details id={id} open={target === b.rowid} className={disclosure} data-kind="tool_result">
          <summary className="px-3 py-2 text-muted-foreground">
            <ChevronRight className={chevron} />
            <span className="font-mono text-xs">Tool result</span>
          </summary>
          <div className="border-t px-3 py-3">
            <pre className={cn(pre, "whitespace-pre-wrap")}>{clean(text)}</pre>
          </div>
        </details>
      );

    default:
      return (
        <details id={id} open={target === b.rowid} className={cn(disclosure, "border-none bg-transparent")} data-kind="meta">
          <summary className="px-1 py-1 text-xs text-muted-foreground">
            <ChevronRight className={chevron} />
            <Info className="size-3.5" />
            System message
          </summary>
          <pre className="mt-1 px-1 font-mono text-xs whitespace-pre-wrap text-muted-foreground">{clean(text)}</pre>
        </details>
      );
  }
}
