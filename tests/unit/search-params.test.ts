import { test, expect } from "vitest";
import { parseSearch, extraFilterCount } from "../../lib/search-params";

const NOW = Date.parse("2026-12-20T12:00:00Z");

test("an empty URL means no filters", () => {
  const p = parseSearch({}, NOW);
  expect(p).toEqual({
    q: "",
    includeTools: false,
    projectId: "",
    agent: "",
    tool: "",
    file: "",
    since: "",
    starred: false,
    tag: "",
    sinceMs: undefined,
  });
  expect(extraFilterCount(p)).toBe(0);
});

test("reads every filter, trimming words and the path", () => {
  const p = parseSearch(
    { q: " webhook ", project: "abc", tools: "1", tool: "Edit", file: " src/ ", since: "7d", starred: "1", tag: "bug" },
    NOW
  );
  expect(p).toMatchObject({ q: "webhook", projectId: "abc", includeTools: true, tool: "Edit", file: "src/", since: "7d", starred: true, tag: "bug" });
  expect(p.sinceMs).toBe(NOW - 7 * 86_400_000);
  expect(extraFilterCount(p)).toBe(5);
});

test("the coding tool filter takes only known tools", () => {
  expect(parseSearch({ app: "codex" }, NOW).agent).toBe("codex");
  expect(extraFilterCount(parseSearch({ app: "codex" }, NOW))).toBe(1);
  expect(parseSearch({ app: "any" }, NOW).agent).toBe("");
  expect(parseSearch({ app: "toString" }, NOW).agent).toBe("");
});

test("the form's 'any' and 'all' values and unknown times are no filter", () => {
  const p = parseSearch({ project: "all", tool: "any", tag: "any", since: "forever", starred: "yes" }, NOW);
  expect(p).toMatchObject({ projectId: "", tool: "", tag: "", since: "", starred: false, sinceMs: undefined });
});
