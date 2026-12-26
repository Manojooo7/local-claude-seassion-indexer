"use client";

import Link from "next/link";
import { LoaderCircle, NotebookPen, Plus, Tag, X } from "lucide-react";
import { useSessionNotes } from "@/hooks/session/use-session-notes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * Tags and a private note for one session. Tags link to every session with that tag; the
 * note is plain text, kept in the index and never written to the log.
 */
export function SessionNotes({
  sessionId,
  tags,
  note,
  knownTags,
}: {
  sessionId: string;
  tags: string[];
  note: string;
  /** Tags used on other sessions, offered as suggestions. */
  knownTags: string[];
}) {
  const notes = useSessionNotes(sessionId, { tags, note, knownTags });
  const { pending } = notes;

  return (
    <section aria-label="Tags and note" className="space-y-3 rounded-lg border bg-card p-4" data-testid="session-notes">
      <div className="flex flex-wrap items-center gap-2">
        <Tag className="size-4 text-muted-foreground" aria-hidden />
        <ul className="contents" aria-label="Tags">
          {tags.map((t) => (
            <li key={t} className="inline-flex items-center rounded-md border bg-secondary text-xs font-medium text-secondary-foreground">
              <Link href={`/tags/${encodeURIComponent(t)}`} className="py-0.5 pl-2 hover:underline">
                {t}
              </Link>
              <button
                type="button"
                className="rounded-r-md px-1 py-0.5 text-muted-foreground hover:text-foreground disabled:opacity-50"
                aria-label={`Remove tag ${t}`}
                disabled={pending}
                onClick={() => notes.removeTag(t)}
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
        <form
          className="flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            notes.addTag();
          }}
        >
          <Input
            value={notes.tagText}
            onChange={(e) => notes.setTagText(e.target.value)}
            placeholder={tags.length ? "Add tag" : "Add a tag, like bug or idea"}
            aria-label="New tag"
            list="known-tags"
            maxLength={200}
            className="h-7 w-44 text-xs md:text-xs"
          />
          <datalist id="known-tags">
            {notes.suggestions.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          <Button
            type="submit"
            variant="ghost"
            size="icon-sm"
            className="size-7"
            aria-label="Add tag"
            disabled={pending || !notes.tagText.trim()}
          >
            <Plus />
          </Button>
        </form>
        {pending && <LoaderCircle className="size-4 animate-spin text-muted-foreground" aria-label="Saving" />}
      </div>

      {notes.editing ? (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            notes.saveNote();
          }}
        >
          <textarea
            value={notes.draft}
            onChange={(e) => notes.setDraft(e.target.value)}
            autoFocus
            rows={4}
            maxLength={10_000}
            aria-label="Note"
            placeholder="What was this session about? What's left to do?"
            className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
          />
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={pending}>
              Save note
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={notes.cancelEditing}>
              Cancel
            </Button>
          </div>
        </form>
      ) : note ? (
        <div className="flex items-start gap-2">
          <NotebookPen className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <p className="flex-1 text-sm whitespace-pre-wrap" data-testid="note">
            {note}
          </p>
          <Button variant="ghost" size="sm" onClick={notes.startEditing}>
            Edit note
          </Button>
        </div>
      ) : (
        <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground" onClick={notes.startEditing}>
          <NotebookPen />
          Add a note
        </Button>
      )}

      {notes.error && (
        <p role="alert" className="text-xs text-destructive">
          {notes.error}
        </p>
      )}
    </section>
  );
}
