// Stars, tags and notes the user adds to sessions. They live in index.db next to the index,
// never in the .jsonl logs, and are kept when a session is deleted (so a restore brings them
// back). Everything that lists them joins `sessions`, so only indexed sessions show up.
import { db } from "./db";

export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 40;
export const MAX_NOTE_LENGTH = 10_000;

export type Marks = { starred: boolean; note: string; tags: string[] };
export type TagCount = { tag: string; sessions: number };

/**
 * A tag as it is stored: trimmed, lower case, inner spaces as dashes, without "#" in front
 * or commas. Returns "" when nothing is left.
 */
export function normalizeTag(raw: string): string {
  return raw
    .normalize("NFC")
    .trim()
    .replace(/^#+/, "")
    .replace(/[,`\u0000-\u001f\u007f]/g, " ")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .slice(0, MAX_TAG_LENGTH)
    .replace(/-+$/, "");
}

function touch(id: string) {
  db()
    .prepare(
      `INSERT INTO session_marks(session_id, updated_at) VALUES (?, ?)
       ON CONFLICT(session_id) DO UPDATE SET updated_at = excluded.updated_at`
    )
    .run(id, Date.now());
}

/** Drops the marks row once it holds nothing, so an unstarred session with no note leaves no trace. */
function tidy(id: string) {
  db().prepare("DELETE FROM session_marks WHERE session_id = ? AND starred = 0 AND note = ''").run(id);
}

export function getMarks(id: string): Marks {
  const row = db().prepare("SELECT starred, note FROM session_marks WHERE session_id = ?").get(id) as
    | { starred: number; note: string }
    | undefined;
  const tags = (db().prepare("SELECT tag FROM session_tags WHERE session_id = ? ORDER BY tag").all(id) as { tag: string }[]).map(
    (r) => r.tag
  );
  return { starred: !!row?.starred, note: row?.note ?? "", tags };
}

export function setStarred(id: string, starred: boolean) {
  const conn = db();
  conn.transaction(() => {
    touch(id);
    conn.prepare("UPDATE session_marks SET starred = ? WHERE session_id = ?").run(starred ? 1 : 0, id);
    tidy(id);
  })();
}

/** Saves the note; an empty or blank note removes it. Throws if it is too long. */
export function setNote(id: string, note: string) {
  const text = note.replace(/\r\n/g, "\n").trim();
  if (text.length > MAX_NOTE_LENGTH) throw new Error(`Notes can be up to ${MAX_NOTE_LENGTH.toLocaleString("en")} characters.`);
  const conn = db();
  conn.transaction(() => {
    touch(id);
    conn.prepare("UPDATE session_marks SET note = ? WHERE session_id = ?").run(text, id);
    tidy(id);
  })();
}

/**
 * Adds one or more tags, given separated by commas. Returns the tags the session now has.
 * Throws when no valid tag is given or the session would have too many.
 */
export function addTags(id: string, raw: string): string[] {
  const wanted = [...new Set(raw.split(",").map(normalizeTag).filter(Boolean))];
  if (!wanted.length) throw new Error("Enter a tag.");
  const conn = db();
  return conn.transaction(() => {
    const have = new Set(getMarks(id).tags);
    const added = wanted.filter((t) => !have.has(t));
    if (have.size + added.length > MAX_TAGS) throw new Error(`A session can have up to ${MAX_TAGS} tags.`);
    const ins = conn.prepare("INSERT OR IGNORE INTO session_tags(session_id, tag) VALUES (?, ?)");
    for (const t of added) ins.run(id, t);
    return getMarks(id).tags;
  })();
}

export function removeTag(id: string, tag: string) {
  db().prepare("DELETE FROM session_tags WHERE session_id = ? AND tag = ?").run(id, tag);
}

/** Every tag on an indexed session, with how many sessions have it, most used first. */
export function allTags(): TagCount[] {
  return db()
    .prepare(
      `SELECT t.tag, COUNT(*) AS sessions FROM session_tags t JOIN sessions s ON s.id = t.session_id
       GROUP BY t.tag ORDER BY sessions DESC, t.tag`
    )
    .all() as TagCount[];
}

/** Stars, tags and whether there is a note, for many sessions at once (for lists). */
export function marksFor(ids: string[]): Map<string, { starred: boolean; hasNote: boolean; tags: string[] }> {
  const out = new Map<string, { starred: boolean; hasNote: boolean; tags: string[] }>();
  if (!ids.length) return out;
  const json = JSON.stringify(ids);
  const conn = db();
  const get = (id: string) => {
    let m = out.get(id);
    if (!m) out.set(id, (m = { starred: false, hasNote: false, tags: [] }));
    return m;
  };
  for (const r of conn
    .prepare(`SELECT session_id, starred, note <> '' AS has_note FROM session_marks WHERE session_id IN (SELECT value FROM json_each(?))`)
    .all(json) as { session_id: string; starred: number; has_note: number }[]) {
    const m = get(r.session_id);
    m.starred = !!r.starred;
    m.hasNote = !!r.has_note;
  }
  for (const r of conn
    .prepare(`SELECT session_id, tag FROM session_tags WHERE session_id IN (SELECT value FROM json_each(?)) ORDER BY tag`)
    .all(json) as { session_id: string; tag: string }[]) {
    get(r.session_id).tags.push(r.tag);
  }
  return out;
}
