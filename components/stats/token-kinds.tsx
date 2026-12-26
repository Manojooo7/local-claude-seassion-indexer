import type { TokenCounts } from "@/services/stats";
import { compactNumber } from "@/lib/stats-range";

/** The four kinds of tokens, in the order the stats page shows them. */
export const TOKEN_KINDS: { key: keyof TokenCounts; label: string; hint: string }[] = [
  { key: "input", label: "Input", hint: "New input Claude read: your prompts, tool output and files" },
  { key: "output", label: "Output", hint: "What Claude wrote, thinking and tool calls included" },
  { key: "cacheWrite", label: "Cache writes", hint: "Input stored in the prompt cache for later turns" },
  { key: "cacheRead", label: "Cache reads", hint: "Input read back from the prompt cache" },
];

/** Tokens of each kind, shown when hovering a column of the tokens chart. */
export function TokenDetail({ t }: { t: TokenCounts }) {
  return (
    <dl className="mt-1 grid grid-cols-[auto_auto] gap-x-3 text-muted-foreground">
      {TOKEN_KINDS.map((k) => (
        <div key={k.key} className="contents">
          <dt>{k.label}</dt>
          <dd className="text-right tabular-nums">{compactNumber(t[k.key])}</dd>
        </div>
      ))}
    </dl>
  );
}
