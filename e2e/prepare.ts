// Builds the e2e data folder: copies fixtures, generates a long session, writes
// config.json and indexes everything before the server starts.
import fs from "node:fs";
import path from "node:path";
import { E2E_ROOT, E2E_HOME, E2E_LOGS, BIG, EXTRA, DOOMED, GONE, EDITS } from "./paths";

process.env.SESSIONDEX_HOME = E2E_HOME;

fs.rmSync(E2E_ROOT, { recursive: true, force: true });
fs.mkdirSync(E2E_HOME, { recursive: true });
fs.cpSync(path.resolve("fixtures/projects"), path.join(E2E_LOGS, "projects"), { recursive: true });
fs.cpSync(path.resolve("fixtures/backup"), path.join(E2E_LOGS, "backup"), { recursive: true });
// Codex's home folder; the e2e server runs with CODEX_HOME pointing here, so it resumes by ID.
fs.cpSync(path.resolve("fixtures/codex"), path.join(E2E_LOGS, "codex"), { recursive: true });

const line = (sid: string, cwd: string, role: "user" | "assistant", uuid: string, ts: string, content: unknown, msg = {}) =>
  JSON.stringify({ type: role, uuid, sessionId: sid, timestamp: ts, cwd, message: { role, content, ...msg } });

// 400 turns, so the session page needs three pages.
const big: string[] = [];
for (let i = 0; i < 200; i++) {
  const ts = new Date(Date.parse("2026-12-02T10:00:00Z") + i * 1000).toISOString();
  big.push(line(BIG, "/Users/demo/big", "user", `u${i}`, ts, `Prompt number ${i} zebra${i}`));
  // The first reply carries a remote "tracking pixel" and an external link: viewing it must not contact example.com.
  const reply =
    i === 0
      ? "Reply number 0 ![tracking pixel](https://example.com/pixel.png?session=demo) see [the docs](https://example.com/docs)"
      : `Reply number ${i}`;
  big.push(line(BIG, "/Users/demo/big", "assistant", `a${i}`, ts, [{ type: "text", text: reply }]));
}
big.push(JSON.stringify({ type: "ai-title", aiTitle: "Long session", sessionId: BIG }));
fs.mkdirSync(path.join(E2E_LOGS, "big", "-Users-demo-big"), { recursive: true });
fs.writeFileSync(path.join(E2E_LOGS, "big", "-Users-demo-big", `${BIG}.jsonl`), big.join("\n") + "\n");

// A session of its own for the delete test, so deleting it leaves the others alone.
fs.mkdirSync(path.join(E2E_LOGS, "big", "-Users-demo-doomed"), { recursive: true });
fs.writeFileSync(
  path.join(E2E_LOGS, "big", "-Users-demo-doomed", `${DOOMED}.jsonl`),
  [
    line(DOOMED, "/Users/demo/doomed", "user", "d1", "2026-11-10T08:00:00Z", "Try out a throwaway idea"),
    line(DOOMED, "/Users/demo/doomed", "assistant", "d2", "2026-11-10T08:00:10Z", [{ type: "text", text: "Sketched it." }]),
  ].join("\n") + "\n"
);

// A session whose log Claude Code has since deleted: only the index still has it.
const goneFile = path.join(E2E_LOGS, "big", "-Users-demo-gone", `${GONE}.jsonl`);
fs.mkdirSync(path.dirname(goneFile), { recursive: true });
fs.writeFileSync(
  goneFile,
  [
    line(GONE, "/Users/demo/gone", "user", "g1", "2026-10-01T08:00:00Z", "Write the release notes"),
    line(GONE, "/Users/demo/gone", "assistant", "g2", "2026-10-01T08:00:10Z", [{ type: "text", text: "Drafted them in NOTES.md." }]),
  ].join("\n") + "\n"
);

// A session that edits one file and reads another, for the search filters and the files view.
fs.mkdirSync(path.join(E2E_LOGS, "big", "-Users-demo-shop"), { recursive: true });
fs.writeFileSync(
  path.join(E2E_LOGS, "big", "-Users-demo-shop", `${EDITS}.jsonl`),
  [
    line(EDITS, "/Users/demo/shop", "user", "e1", "2026-10-15T08:00:00Z", "Tidy the checkout styles"),
    line(EDITS, "/Users/demo/shop", "assistant", "e2", "2026-10-15T08:00:10Z", [
      { type: "text", text: "Tidied the checkout styles." },
      { type: "tool_use", id: "toolu_e1", name: "Edit", input: { file_path: "/Users/demo/shop/src/checkout.css", old_string: "a", new_string: "b" } },
      { type: "tool_use", id: "toolu_e2", name: "Read", input: { file_path: "/Users/demo/shop/src/cart.ts" } },
    ], {
      // Token usage, for the stats page.
      id: "msg_e2",
      model: "claude-opus-5-5",
      usage: { input_tokens: 1200, output_tokens: 300, cache_creation_input_tokens: 4000, cache_read_input_tokens: 20000 },
    }),
    JSON.stringify({ type: "ai-title", aiTitle: "Checkout styles", sessionId: EDITS }),
  ].join("\n") + "\n"
);

// A folder that is not configured yet; the settings test adds it.
fs.mkdirSync(path.join(E2E_LOGS, "extra", "-Users-demo-extra"), { recursive: true });
fs.writeFileSync(
  path.join(E2E_LOGS, "extra", "-Users-demo-extra", `${EXTRA}.jsonl`),
  [
    line(EXTRA, "/Users/demo/extra", "user", "x1", "2026-12-05T08:00:00Z", "Set up the extra project"),
    line(EXTRA, "/Users/demo/extra", "assistant", "x2", "2026-12-05T08:00:10Z", [{ type: "text", text: "Done." }]),
  ].join("\n") + "\n"
);

fs.writeFileSync(
  path.join(E2E_HOME, "config.json"),
  JSON.stringify(
    {
      sources: [
        { id: "proj", label: "Projects", path: path.join(E2E_LOGS, "projects"), enabled: true },
        { id: "back", label: "Backup", path: path.join(E2E_LOGS, "backup"), enabled: true },
        { id: "big", label: "Big", path: path.join(E2E_LOGS, "big"), enabled: true },
        { id: "codex", label: "Codex", path: path.join(E2E_LOGS, "codex", "sessions"), enabled: true },
      ],
      defaultsAdded: ["claude", "codex"],
      redactSecrets: true,
      autoScanSeconds: 0,
    },
    null,
    2
  )
);

void (async () => {
  const { ingestAll } = await import("../services/ingest");
  const r = await ingestAll();
  fs.rmSync(goneFile);
  console.log(`[e2e] indexed ${r.filesRead} files into ${E2E_HOME}`);
})();
