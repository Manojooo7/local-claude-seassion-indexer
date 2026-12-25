import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

export function Markdown({ text, className }: { text: string; className?: string }) {
  return (
    <div
      className={cn(
        "prose prose-sm prose-neutral dark:prose-invert max-w-none break-words",
        "prose-p:leading-relaxed prose-headings:font-semibold prose-a:underline-offset-4",
        "prose-pre:rounded-md prose-pre:bg-code prose-pre:text-code-foreground prose-pre:text-xs",
        "prose-code:rounded prose-code:bg-muted prose-code:px-1 prose-code:py-0.5 prose-code:font-mono prose-code:text-[0.85em] prose-code:font-normal",
        "prose-code:before:content-none prose-code:after:content-none [&_pre_code]:bg-transparent [&_pre_code]:p-0",
        className
      )}
    >
      {/* react-markdown never renders raw HTML from the text, so logs cannot inject markup. */}
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
    </div>
  );
}
