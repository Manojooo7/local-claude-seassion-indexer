#!/usr/bin/env node
// Runs the Next.js CLI with its usage telemetry turned off.
//
// Next.js sends anonymous usage events (commands run, versions, features used)
// unless NEXT_TELEMETRY_DISABLED is set. A .env file is read too late to stop all
// of them, and `VAR=1 cmd` does not work in npm scripts on Windows, so every npm
// script goes through this launcher instead. Usage: node scripts/next.mjs <next args>
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");

const child = spawn(process.execPath, [nextBin, ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
});
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code, signal) => (signal ? process.kill(process.pid, signal) : process.exit(code ?? 0)));
