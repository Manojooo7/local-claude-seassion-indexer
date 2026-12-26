// Stars, tags and notes, against a copy of fixtures/.
import { test, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sessiondex-marks-"));
const home = path.join(tmp, "data");
const logs = path.join(tmp, "logs");
process.env.SESSIONDEX_HOME = home; // must be set before the modules below are loaded

const STRIPE = "11111111-aaaa-4aaa-8aaa-000000000001";
const BLOG = "22222222-bbbb-4bbb-8bbb-000000000002";

let ingestAll: typeof import("../../services/ingest").ingestAll;
let db: typeof import("../../services/db").db;
let marks: typeof import("../../services/marks");
let forget: typeof import("../../services/forget");

beforeAll(async () => {
  fs.cpSync(path.resolve("fixtures/projects"), path.join(logs, "projects"), { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(
    path.join(home, "config.json"),
    JSON.stringify({
      sources: [{ id: "a", label: "Projects", path: path.join(logs, "projects"), enabled: true }],
      redactSecrets: true,
      autoScanSeconds: 0,
    })
  );
  ({ ingestAll } = await import("../../services/ingest"));
  ({ db } = await import("../../services/db"));
  marks = await import("../../services/marks");
  forget = await import("../../services/forget");
  await ingestAll();
});
afterAll(() => {
  db().close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("tags are trimmed, lower-cased and dashed", () => {
  expect(marks.normalizeTag("  Bug Fix ")).toBe("bug-fix");
  expect(marks.normalizeTag("#idea")).toBe("idea");
  expect(marks.normalizeTag("a`b")).toBe("a-b");
  expect(marks.normalizeTag("   ")).toBe("");
  expect(marks.normalizeTag("x".repeat(100))).toHaveLength(marks.MAX_TAG_LENGTH);
});

test("a session starts with no marks", () => {
  expect(marks.getMarks(STRIPE)).toEqual({ starred: false, note: "", tags: [] });
});

test("starring and unstarring, with no leftover row", () => {
  marks.setStarred(STRIPE, true);
  expect(marks.getMarks(STRIPE).starred).toBe(true);
  marks.setStarred(STRIPE, false);
  expect(marks.getMarks(STRIPE).starred).toBe(false);
  expect(db().prepare("SELECT COUNT(*) AS n FROM session_marks").get()).toEqual({ n: 0 });
});

test("tags: several at once, no duplicates, sorted, removable", () => {
  expect(marks.addTags(STRIPE, "Payments, bug, payments")).toEqual(["bug", "payments"]);
  expect(marks.addTags(STRIPE, "#bug")).toEqual(["bug", "payments"]);
  expect(() => marks.addTags(STRIPE, " , ")).toThrow("Enter a tag.");
  marks.addTags(BLOG, "bug");
  expect(marks.allTags()).toEqual([
    { tag: "bug", sessions: 2 },
    { tag: "payments", sessions: 1 },
  ]);
  marks.removeTag(STRIPE, "payments");
  expect(marks.getMarks(STRIPE).tags).toEqual(["bug"]);
});

test("a session can have at most MAX_TAGS tags", () => {
  const many = Array.from({ length: marks.MAX_TAGS }, (_, i) => `t${i}`).join(",");
  expect(() => marks.addTags(BLOG, many)).toThrow(/up to 20 tags/);
  expect(marks.getMarks(BLOG).tags).toEqual(["bug"]); // nothing added when it would go over
});

test("notes are saved trimmed, and a blank note removes it", () => {
  marks.setNote(STRIPE, "  Left off at the retry logic.\r\nCheck the 409 case.  ");
  expect(marks.getMarks(STRIPE).note).toBe("Left off at the retry logic.\nCheck the 409 case.");
  expect(() => marks.setNote(STRIPE, "x".repeat(marks.MAX_NOTE_LENGTH + 1))).toThrow(/up to 10,000/);
  marks.setNote(BLOG, "temp");
  marks.setNote(BLOG, "   ");
  expect(marks.getMarks(BLOG).note).toBe("");
});

test("marksFor reports stars, notes and tags for a list", () => {
  marks.setStarred(BLOG, true);
  const m = marks.marksFor([STRIPE, BLOG, "missing"]);
  expect(m.get(STRIPE)).toEqual({ starred: false, hasNote: true, tags: ["bug"] });
  expect(m.get(BLOG)).toEqual({ starred: true, hasNote: false, tags: ["bug"] });
  expect(m.has("missing")).toBe(false);
  expect(marks.marksFor([]).size).toBe(0);
});

test("marks survive a rescan, hide while a session is deleted, and come back on restore", async () => {
  await ingestAll();
  expect(marks.getMarks(BLOG)).toEqual({ starred: true, note: "", tags: ["bug"] });

  forget.deleteSession(BLOG);
  expect(marks.allTags()).toEqual([{ tag: "bug", sessions: 1 }]); // only the indexed session counts

  forget.restoreSession(BLOG);
  await ingestAll();
  expect(marks.allTags()).toEqual([{ tag: "bug", sessions: 2 }]);
  expect(marks.getMarks(BLOG).starred).toBe(true);
});
