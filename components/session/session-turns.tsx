import { Bot } from "lucide-react";
import type { ShownTurn, TurnGroup } from "@/hooks/session/session-view";
import { Block } from "@/components/session/session-blocks";

type Props = { target?: number; clean: (t: string) => string };

function Turn({ turn, target, clean }: Props & { turn: ShownTurn }) {
  return (
    <section id={`m-${turn.uuid}`} className="turn space-y-2">
      {turn.blocks.map((b) => (
        <Block
          key={b.block.rowid}
          b={b.block}
          text={b.text}
          result={b.result}
          resultText={b.resultText}
          target={target}
          sidechain={turn.sidechain}
          clean={clean}
        />
      ))}
    </section>
  );
}

/** The turns of one page. A run of subagent turns is indented under a "Subagent" label. */
export function SessionTurns({ groups, ...props }: Props & { groups: TurnGroup[] }) {
  return groups.map((g) =>
    g.sidechain ? (
      <div key={g.turns[0].uuid} className="ml-4 space-y-4 border-l-2 pl-4" data-sidechain>
        <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Bot className="size-3.5" />
          Subagent
        </div>
        {g.turns.map((t) => (
          <Turn key={t.uuid} turn={t} {...props} />
        ))}
      </div>
    ) : (
      g.turns.map((t) => <Turn key={t.uuid} turn={t} {...props} />)
    )
  );
}
