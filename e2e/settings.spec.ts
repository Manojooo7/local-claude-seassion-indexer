import fs from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";
import { DOOMED, E2E_LOGS, E2E_ROOT, STRIPE } from "./paths";

// Runs last (files run in name order on one worker) because it changes the shared config.
test.describe.configure({ mode: "serial" });

test("lists the configured folders with their status", async ({ page }) => {
  await page.goto("/settings");
  const sources = page.getByTestId("source");
  await expect(sources).toHaveCount(4);
  const byPath = (dir: string) => sources.filter({ hasText: path.join(E2E_LOGS, dir) });
  await expect(byPath("projects")).toContainText("Projects folder · 2 session files in 2 projects");
  await expect(byPath("backup")).toContainText("Single project · 1 session file");
  await expect(byPath("codex")).toContainText("Codex sessions · 1 session file");
  await expect(page.getByText("Message blocks")).toBeVisible();
});

test("shows the command that adds the MCP server, with this app's folder", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByText("Let Claude search your history", { exact: true })).toBeVisible();
  const cmd = page.getByTestId("mcp-claude");
  await expect(cmd).toContainText("claude mcp add --scope user sessiondex --");
  await expect(cmd).toContainText("run --silent mcp");
  await expect(cmd).toContainText(path.basename(process.cwd()));
  await expect(page.getByTestId("mcp-codex")).toContainText("codex mcp add sessiondex --");
});

test("rejects folders that do not hold sessions", async ({ page }) => {
  await page.goto("/settings");
  const pathInput = page.getByRole("textbox", { name: "Folder path" });
  // Scope to the form: Next.js adds its own role="alert" route announcer to every page.
  const alert = page.locator("form").filter({ has: pathInput }).getByRole("alert");

  await pathInput.fill(path.join(E2E_ROOT, "nope"));
  await page.getByRole("button", { name: "Add folder" }).click();
  await expect(alert).toContainText("Folder not found");

  await pathInput.fill(E2E_ROOT);
  await page.getByRole("button", { name: "Add folder" }).click();
  await expect(alert).toContainText("No Claude Code or Codex session logs");

  await pathInput.fill(path.join(E2E_LOGS, "projects"));
  await page.getByRole("button", { name: "Add folder" }).click();
  await expect(alert).toContainText("already added");
  await expect(page.getByTestId("source")).toHaveCount(4);
});

test("adds, pauses, resumes and removes a folder", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("textbox", { name: "Folder path" }).fill(path.join(E2E_LOGS, "extra"));
  await page.getByRole("textbox", { name: "Label" }).fill("Extra");
  await page.getByRole("button", { name: "Add folder" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Added" })).toHaveText("Added: 1 sessions in 1 projects.");

  const extra = page.getByTestId("source").filter({ hasText: "Extra" });
  await expect(extra).toContainText("Projects folder · 1 session file in 1 project");
  await expect(page.getByRole("list", { name: "Projects" }).getByRole("link", { name: /extra/ })).toBeVisible();

  await extra.getByRole("button", { name: "Pause Extra" }).click();
  await expect(extra).toContainText("Paused");
  await extra.getByRole("button", { name: "Resume Extra" }).click();
  await expect(extra).toContainText("Projects folder");

  await extra.getByRole("button", { name: "Remove Extra" }).click();
  await expect(page.getByTestId("source")).toHaveCount(4);
  // Indexed sessions stay: the index is the backup.
  await expect(page.getByRole("list", { name: "Projects" }).getByRole("link", { name: /extra/ })).toBeVisible();
});

test("forgets the sessions of a removed folder after confirming", async ({ page }) => {
  const log = path.join(E2E_LOGS, "extra", "-Users-demo-extra", "44444444-dddd-4ddd-8ddd-000000000004.jsonl");
  const before = fs.readFileSync(log, "utf8");
  await page.goto("/settings");
  const removed = page.getByTestId("removed-source").filter({ hasText: "Extra" });
  await expect(removed).toContainText(path.join(E2E_LOGS, "extra"));
  await expect(removed).toContainText("1 session only from this folder");

  await removed.getByRole("button", { name: "Forget Extra" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Forget Extra?" });
  await expect(dialog).toContainText("log files in");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(removed).toBeVisible();

  await removed.getByRole("button", { name: "Forget Extra" }).click();
  await dialog.getByRole("button", { name: "Delete 1 session" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Deleted 1 session from the index" })).toBeVisible();
  await expect(page.getByTestId("removed-source")).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Projects" }).getByRole("link", { name: /extra/ })).toHaveCount(0);
  expect(fs.readFileSync(log, "utf8"), "the log is untouched").toBe(before);
});

test("deletes a session after confirming, keeps it out on rescan, and restores it", async ({ page }) => {
  const log = path.join(E2E_LOGS, "big", "-Users-demo-doomed", `${DOOMED}.jsonl`);
  const before = fs.readFileSync(log, "utf8");
  const projects = page.getByRole("list", { name: "Projects" });

  await page.goto(`/s/${DOOMED}`);
  await page.getByRole("button", { name: "Delete" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete this session from the index?" });
  await expect(dialog).toContainText("The original .jsonl log is not touched");
  await expect(dialog).toContainText("Scans will not add it back");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Try out a throwaway idea" })).toBeVisible();

  await page.getByRole("button", { name: "Delete" }).click();
  await dialog.getByRole("button", { name: "Delete session" }).click();
  // Its project had no other session, so the app goes home.
  await expect(page).toHaveURL(/\/\?deleted=1$/);
  await expect(page.getByRole("status").filter({ hasText: "Session deleted" })).toBeVisible();
  await expect(projects.getByRole("link", { name: /doomed/ })).toHaveCount(0);
  expect(fs.readFileSync(log, "utf8"), "the log is untouched").toBe(before);

  await page.goto("/settings");
  await page.getByRole("button", { name: "Rescan now" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Scanned" })).toBeVisible();
  const deleted = page.getByTestId("deleted-session").filter({ hasText: "Try out a throwaway idea" });
  await expect(deleted).toContainText("doomed");
  expect((await page.goto(`/s/${DOOMED}`))?.status()).toBe(404);

  await page.goto("/settings");
  await deleted.getByRole("button", { name: "Restore Try out a throwaway idea" }).click();
  await expect(page.getByTestId("deleted-session")).toHaveCount(0);
  await expect(projects.getByRole("link", { name: /doomed/ })).toBeVisible();
  await page.goto(`/s/${DOOMED}`);
  await expect(page.getByText("Sketched it.")).toBeVisible();
});

test("secret masking can be turned off and on", async ({ page }) => {
  const setMasking = async (on: boolean) => {
    await page.goto("/settings");
    const sw = page.getByRole("switch", { name: "Hide secrets" });
    if ((await sw.getAttribute("aria-checked")) !== String(on)) await sw.click();
    await page.getByRole("button", { name: "Save preferences" }).click();
    await expect(page.getByRole("switch", { name: "Hide secrets" })).toHaveAttribute("aria-checked", String(on));
  };

  await setMasking(false);
  await page.goto(`/s/${STRIPE}`);
  await expect(page.locator('[data-kind="prompt"]')).toContainText("STRIPE_SECRET_KEY=fake-key-for-testing-123456");

  await setMasking(true);
  await page.goto(`/s/${STRIPE}`);
  await expect(page.locator('[data-kind="prompt"]')).toContainText("STRIPE_SECRET_KEY=•••");
});

test("saves the rescan interval", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("spinbutton", { name: "Rescan every" }).fill("120");
  await page.getByRole("button", { name: "Save preferences" }).click();
  await page.reload();
  await expect(page.getByRole("spinbutton", { name: "Rescan every" })).toHaveValue("120");
  await page.getByRole("spinbutton", { name: "Rescan every" }).fill("0");
  await page.getByRole("button", { name: "Save preferences" }).click();
});

test("rescan reports what it did", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Rescan now" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Scanned" })).toContainText(/Scanned \d+ files, 0 changed/);
});
