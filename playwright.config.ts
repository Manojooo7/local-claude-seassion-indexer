import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { E2E_HOME, E2E_LOGS, E2E_PORT } from "./e2e/paths";

export default defineConfig({
  testDir: "e2e",
  // The settings tests change the shared config, so run everything in order on one worker.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${E2E_PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `tsx e2e/prepare.ts && node scripts/next.mjs build && node scripts/next.mjs start -H 127.0.0.1 -p ${E2E_PORT}`,
    url: `http://127.0.0.1:${E2E_PORT}`,
    // Claude Code's own folder is the e2e projects folder, and Codex's is the e2e codex folder,
    // so sessions there resume by ID.
    env: { SESSIONDEX_HOME: E2E_HOME, CLAUDE_CONFIG_DIR: E2E_LOGS, CODEX_HOME: path.join(E2E_LOGS, "codex") },
    reuseExistingServer: false,
    timeout: 240_000,
    stdout: "pipe",
  },
});
