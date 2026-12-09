// CLI: npm run ingest  — scans every enabled source folder into ~/.claude-history/index.db
import { ingestAll } from "../lib/ingest";
import { readConfig, dataHome } from "../lib/config";

const cfg = readConfig();
console.log(`Data folder: ${dataHome()}`);
for (const s of cfg.sources) console.log(`  ${s.enabled ? "●" : "○"} ${s.label}: ${s.path}`);
if (!cfg.sources.length) console.log("  No sources yet. Add one on the Settings page.");

ingestAll().then((r) => {
  console.log(
    `Read ${r.filesRead}/${r.filesSeen} files, ${r.linesRead} lines (${r.badLines} unreadable), ` +
      `${r.sessionsTouched} sessions updated in ${r.ms} ms`
  );
  for (const e of r.errors) console.warn("  ! " + e);
});
