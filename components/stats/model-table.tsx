import type { ModelUsage } from "@/services/stats";
import { compactNumber } from "@/lib/stats-range";
import { TOKEN_KINDS } from "@/components/stats/token-kinds";

/** Responses and tokens per model. */
export function ModelTable({ models }: { models: ModelUsage[] }) {
  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-left text-sm" data-testid="model-table">
        <thead className="bg-muted text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-1.5 font-medium">Model</th>
            <th className="px-3 py-1.5 text-right font-medium">Responses</th>
            {TOKEN_KINDS.map((k) => (
              <th key={k.key} className="px-3 py-1.5 text-right font-medium">
                {k.label}
              </th>
            ))}
            <th className="px-3 py-1.5 text-right font-medium">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {models.map((m) => (
            <tr key={m.model}>
              <td className="px-3 py-1.5 font-mono text-xs whitespace-nowrap">{m.model}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{m.responses.toLocaleString()}</td>
              {TOKEN_KINDS.map((k) => (
                <td key={k.key} className="px-3 py-1.5 text-right tabular-nums" title={m[k.key].toLocaleString()}>
                  {compactNumber(m[k.key])}
                </td>
              ))}
              <td className="px-3 py-1.5 text-right font-medium tabular-nums" title={m.total.toLocaleString()}>
                {compactNumber(m.total)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
