import path from "node:path";
import { test, expect } from "@playwright/test";
import { E2E_LOGS, E2E_ROOT, STRIPE } from "./paths";

// Runs last (files run in name order on one worker) because it changes the shared config.
test.describe.configure({ mode: "serial" });

test("lists the configured folders with their status", async ({ page }) => {
  await page.goto("/settings");
  const sources = page.getByTestId("source");
  await expect(sources).toHaveCount(3);
  const byPath = (dir: string) => sources.filter({ hasText: path.join(E2E_LOGS, dir) });
  await expect(byPath("projects")).toContainText("Projects folder · 2 session files in 2 projects");
  await expect(byPath("backup")).toContainText("Single project · 1 session file");
  await expect(page.getByText("Message blocks")).toBeVisible();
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
  await expect(alert).toContainText("No .jsonl session files");

  await pathInput.fill(path.join(E2E_LOGS, "projects"));
  await page.getByRole("button", { name: "Add folder" }).click();
  await expect(alert).toContainText("already added");
  await expect(page.getByTestId("source")).toHaveCount(3);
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
  await expect(page.getByTestId("source")).toHaveCount(3);
  // Indexed sessions stay: the index is the backup.
  await expect(page.getByRole("list", { name: "Projects" }).getByRole("link", { name: /extra/ })).toBeVisible();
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
