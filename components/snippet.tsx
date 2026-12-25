import { MARK_START, MARK_END } from "@/lib/markers";

/** Renders an FTS snippet, turning the private marker characters into <mark>. */
/** Drop markdown emphasis and code markers so snippets read as plain text. */
export function plainSnippet(text: string): string {
  return text.replace(/(\*\*|__|`+)/g, "");
}

export function Snippet({ text }: { text: string }) {
  const parts: React.ReactNode[] = [];
  let rest = plainSnippet(text);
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
