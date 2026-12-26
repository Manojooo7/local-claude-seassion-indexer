// Runs once when the server starts: index right away, then keep rescanning
// every `autoScanSeconds` (from Settings) so new sessions show up on their own.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const g = globalThis as unknown as { __autoScan?: boolean };
  if (g.__autoScan) return;
  g.__autoScan = true;

  const { ingestAll } = await import("./services/ingest");
  const { readConfig } = await import("./services/config");

  const scan = async () => {
    try {
      const r = await ingestAll();
      if (r.filesRead) console.log(`[sessiondex] indexed ${r.filesRead} changed files in ${r.ms} ms`);
    } catch (e) {
      console.error("[sessiondex] scan failed:", e);
    }
  };
  // When auto-scan is off (0), keep checking the setting so turning it back on works without a restart.
  const loop = async () => {
    const every = readConfig().autoScanSeconds;
    if (every > 0) await scan();
    setTimeout(loop, (every > 0 ? every : 30) * 1000).unref();
  };

  // Index once at startup without blocking the server from starting, then keep looping.
  void scan().then(() => setTimeout(loop, readConfig().autoScanSeconds * 1000 || 30_000).unref());
}
