import { test } from "vitest";
import assert from "node:assert/strict";
import { buildTurns, paginate, pageOfTurn, turnOfBlock, optionsToShow, type OutlineRow } from "../../lib/turns";

let id = 0;
const row = (uuid: string, kind: string, extra: Partial<OutlineRow> = {}): OutlineRow => ({
  rowid: ++id,
  uuid,
  role: kind === "prompt" || kind === "tool_result" ? "user" : "assistant",
  kind,
  tool_name: null,
  tool_use_id: null,
  is_error: 0,
  is_sidechain: 0,
  ts: id,
  ...extra,
});

const rows = [
  row("p1", "prompt"),
  row("a1", "thinking"),
  row("a1", "text"),
  row("a1", "tool_use", { tool_use_id: "t1" }),
  row("r1", "tool_result", { tool_use_id: "t1" }),
  row("x1", "tool_result", { tool_use_id: "orphan" }),
  row("m1", "meta"),
  row("s1", "text", { is_sidechain: 1 }),
];
const hidden = { showThinking: false, showMeta: false };

test("groups blocks by message and folds tool results into their call", () => {
  const { turns, resultFor } = buildTurns(rows, hidden);
  assert.deepEqual(
    turns.map((t) => [t.uuid, t.blocks.map((b) => b.kind)]),
    [
      ["p1", ["prompt"]],
      ["a1", ["text", "tool_use"]],
      ["x1", ["tool_result"]], // a result without its call is still shown
    ]
  );
  assert.equal(resultFor.get("t1")?.uuid, "r1");
});

test("thinking, meta and side-chain blocks show when asked", () => {
  const { turns } = buildTurns(rows, { showThinking: true, showMeta: true });
  assert.deepEqual(turns.map((t) => t.uuid), ["p1", "a1", "x1", "m1", "s1"]);
  assert.equal(turns[1].blocks[0].kind, "thinking");
  assert.equal(turns[4].sidechain, true);
});

test("turnOfBlock finds a folded tool result through its call", () => {
  const { turns, resultFor } = buildTurns(rows, hidden);
  const result = rows.find((r) => r.uuid === "r1")!;
  assert.equal(turnOfBlock(turns, resultFor, result.rowid)?.uuid, "a1");
  assert.equal(turnOfBlock(turns, resultFor, rows[1].rowid), undefined); // hidden thinking
});

test("optionsToShow turns on what a target needs", () => {
  assert.deepEqual(optionsToShow(rows[1], hidden), { showThinking: true, showMeta: false });
  assert.deepEqual(optionsToShow(rows[7], hidden), { showThinking: false, showMeta: true });
  assert.deepEqual(optionsToShow(undefined, hidden), hidden);
});

test("paginate clamps page numbers", () => {
  const items = Array.from({ length: 25 }, (_, i) => i);
  assert.deepEqual(paginate(items, 1, 10).items, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const last = paginate(items, 99, 10);
  assert.equal(last.page, 3);
  assert.deepEqual(last.items, [20, 21, 22, 23, 24]);
  assert.equal(paginate(items, 0, 10).page, 1);
  assert.equal(paginate(items, NaN, 10).page, 1);
  assert.equal(paginate([], 1, 10).pages, 1);
});

test("pageOfTurn", () => {
  const turns = Array.from({ length: 25 }, (_, i) => ({ uuid: `t${i}`, role: "user", sidechain: false, ts: i, blocks: [] }));
  assert.equal(pageOfTurn(turns, "t0", 10), 1);
  assert.equal(pageOfTurn(turns, "t10", 10), 2);
  assert.equal(pageOfTurn(turns, "nope", 10), undefined);
});

test("groupSidechains frames each run of subagent turns once", async () => {
  const { groupSidechains } = await import("../../lib/turns");
  const t = (s: boolean, n: string) => ({ uuid: n, sidechain: s });
  const groups = groupSidechains([t(false, "a"), t(true, "b"), t(true, "c"), t(false, "d"), t(true, "e")]);
  assert.deepEqual(
    groups.map((g) => [g.sidechain, g.turns.map((x) => x.uuid).join("")]),
    [
      [false, "a"],
      [true, "bc"],
      [false, "d"],
      [true, "e"],
    ]
  );
  assert.deepEqual(groupSidechains([]), []);
});
