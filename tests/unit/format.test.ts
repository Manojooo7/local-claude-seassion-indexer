import { describe, expect, test } from "vitest";
import { ago, duration, plural, when } from "../../lib/format";
import { toolIcon } from "../../components/common/tool-icon";
import { plainSnippet } from "../../components/common/snippet";
import { Bot, FilePen, Terminal, Wrench } from "lucide-react";

describe("duration", () => {
  test.each([
    [0, 20_000, "<1 min"],
    [0, 5 * 60_000, "5 min"],
    [0, 125 * 60_000, "2 h 5 min"],
    [0, 72 * 3_600_000, "3 days"],
  ])("%i → %i is %s", (a, b, out) => expect(duration(a + 1, b + 1)).toBe(out));

  test("missing or backwards times give nothing", () => {
    expect(duration(null, 5)).toBe("");
    expect(duration(10, 5)).toBe("");
  });
});

describe("ago", () => {
  const now = Date.parse("2026-12-10T12:00:00Z");
  test.each([
    [now - 10_000, "just now"],
    [now - 5 * 60_000, "5 min ago"],
    [now - 3 * 3_600_000, "3 h ago"],
    [now - 2 * 86_400_000, "2 d ago"],
  ])("%i", (ts, out) => expect(ago(ts, now)).toBe(out));

  test("old times fall back to a date, none to never", () => {
    expect(ago(now - 30 * 86_400_000, now)).toBe(when(now - 30 * 86_400_000));
    expect(ago(null, now)).toBe("never");
  });
});

test("plural", () => {
  expect(plural(1, "prompt")).toBe("1 prompt");
  expect(plural(2, "prompt")).toBe("2 prompts");
  expect(plural(1200, "match", "matches")).toBe("1,200 matches");
});

test("toolIcon maps known tools and falls back to a wrench", () => {
  expect(toolIcon("Bash")).toBe(Terminal);
  expect(toolIcon("Edit")).toBe(FilePen);
  expect(toolIcon("Task")).toBe(Bot);
  expect(toolIcon("mcp__github__create_issue")).toBe(Wrench);
  expect(toolIcon(null)).toBe(Wrench);
});

test("plainSnippet drops markdown emphasis and code markers", () => {
  expect(plainSnippet("I'll add a **webhook route** in `src/x.ts`")).toBe("I'll add a webhook route in src/x.ts");
});
