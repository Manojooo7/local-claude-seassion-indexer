// Plain HTML charts for the stats page: no chart library and no client JavaScript.
// One series each, in the one chart color; values show on hover or keyboard focus,
// and every chart has a table view.
import Link from "next/link";
import { cn } from "@/lib/utils";

export type Column = { key: string; label: string; value: number; detail?: React.ReactNode };

/** The smallest "nice" number (1, 2, 2.5, 5 × 10ⁿ) at or above n, for the top of an axis. */
export function niceCeil(n: number): number {
  if (n <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(n));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= n) return m * p;
  return 10 * p;
}

export function ColumnChart({
  columns,
  label,
  format = (n) => n.toLocaleString(),
  testId,
}: {
  columns: Column[];
  /** What the chart shows, for screen readers and the table header. */
  label: string;
  format?: (n: number) => string;
  testId?: string;
}) {
  const top = niceCeil(Math.max(0, ...columns.map((c) => c.value)));
  const n = columns.length;
  const ticks = [0, Math.floor(n / 2), n - 1].filter((v, i, a) => v >= 0 && a.indexOf(v) === i);
  return (
    <figure className="space-y-2" data-testid={testId}>
      <div className="flex gap-2">
        <div className="flex h-40 w-12 shrink-0 flex-col justify-between text-right text-xs tabular-nums text-muted-foreground" aria-hidden>
          <span className="-translate-y-1/2">{format(top)}</span>
          <span className="-translate-y-1/2">{format(top / 2)}</span>
          <span className="translate-y-1/2">0</span>
        </div>
        <div className="relative h-40 flex-1">
          <div className="absolute inset-x-0 top-0 border-t border-border" aria-hidden />
          <div className="absolute inset-x-0 top-1/2 border-t border-border" aria-hidden />
          <ul className="absolute inset-0 flex items-end gap-[2px] border-b border-border" aria-label={label}>
            {columns.map((c, i) => (
              <li
                key={c.key}
                tabIndex={0}
                data-value={c.value}
                aria-label={`${c.label}: ${format(c.value)}`}
                className="group relative flex h-full min-w-0 flex-1 items-end justify-center outline-none"
              >
                <div
                  className="w-full max-w-6 rounded-t-[4px] bg-chart-1 transition-opacity group-hover:opacity-80 group-focus-visible:opacity-80"
                  style={{ height: c.value ? `max(2px, ${(c.value / top) * 100}%)` : 0 }}
                />
                <div
                  role="tooltip"
                  className={cn(
                    "pointer-events-none absolute bottom-full z-10 mb-1 hidden w-max max-w-56 rounded-md border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-md group-hover:block group-focus-visible:block",
                    i < n / 4 ? "left-0" : i >= (3 * n) / 4 ? "right-0" : "left-1/2 -translate-x-1/2"
                  )}
                >
                  <div className="font-medium">{c.label}</div>
                  <div className="tabular-nums">{format(c.value)}</div>
                  {c.detail}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="relative ml-14 h-4 text-xs text-muted-foreground" aria-hidden>
        {ticks.map((t) => (
          <span
            key={t}
            className={cn(
              "absolute whitespace-nowrap",
              t === 0 ? "left-0" : t === n - 1 ? "right-0" : "-translate-x-1/2"
            )}
            style={t !== 0 && t !== n - 1 ? { left: `${((t + 0.5) / n) * 100}%` } : undefined}
          >
            {columns[t].label}
          </span>
        ))}
      </div>
      <TableView
        head={["", label]}
        rows={columns.filter((c) => c.value > 0).map((c) => [c.label, format(c.value)])}
      />
    </figure>
  );
}

export type BarRow = { key: string; label: React.ReactNode; value: number; href?: string; hint?: string };

/** Horizontal bars, longest first: a name, its bar and its number. */
export function BarList({ rows, format = (n) => n.toLocaleString(), testId }: { rows: BarRow[]; format?: (n: number) => string; testId?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-1.5" data-testid={testId}>
      {rows.map((r) => {
        const name = r.href ? (
          <Link href={r.href} className="truncate underline-offset-4 hover:underline">
            {r.label}
          </Link>
        ) : (
          <span className="truncate">{r.label}</span>
        );
        return (
          <li key={r.key} className="grid grid-cols-[minmax(6rem,10rem)_1fr_auto] items-center gap-3 text-sm" title={r.hint}>
            {name}
            <div className="h-4" aria-hidden>
              <div className="h-full rounded-r-[4px] bg-chart-1" style={{ width: `max(2px, ${(r.value / max) * 100}%)` }} />
            </div>
            <span className="text-right tabular-nums text-muted-foreground">{format(r.value)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** A collapsed table with the chart's numbers, for screen readers and exact values. */
export function TableView({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  if (!rows.length) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Show as table</summary>
      <div className="mt-2 max-h-72 overflow-auto rounded-md border">
        <table className="w-full text-left">
          <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
            <tr>
              {head.map((h, i) => (
                <th key={i} className={cn("px-3 py-1.5 font-medium", i > 0 && "text-right")}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (
                  <td key={j} className={cn("px-3 py-1.5", j > 0 && "text-right tabular-nums")}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
