import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";

/*
 * Rendering rules that keep viewing a session from contacting anything off this machine:
 * - react-markdown never renders raw HTML from the text, so logs cannot inject markup.
 * - Images are not loaded: a remote image URL would tell that server you opened the
 *   session, and could carry data in its address. They show as a placeholder instead.
 * - Links open only when clicked, in a new tab, with no Referer header.
 * The Content-Security-Policy in next.config.ts enforces the same in the browser.
 */
const components: Components = {
  img: ({ src, alt }) => (
    <span
      className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-dashed px-2 py-0.5 align-middle text-xs text-muted-foreground not-prose"
      title="Images in sessions are not loaded, so nothing is fetched from other sites"
      data-blocked-image
    >
      <ImageOff className="size-3.5 shrink-0" />
      <span className="truncate">
        {alt ? `${alt} · ` : ""}
        {typeof src === "string" ? src : "image"}
      </span>
    </span>
  ),
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow">
      {children}
    </a>
  ),
};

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
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
}
