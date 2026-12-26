import { test, expect } from "@playwright/test";
import { CODEX } from "./paths";

const TITLE = "Add a word count to the notes CLI";

test("Codex sessions are listed with a badge, and Claude Code sessions without one", async ({ page }) => {
  await page.goto("/");
  const row = page.getByTestId("session-list").getByRole("link").filter({ hasText: TITLE });
  await expect(row.getByTestId("agent-badge")).toHaveText("Codex");
  await expect(page.getByTestId("session-list").getByRole("link").filter({ hasText: "Checkout styles" }).getByTestId("agent-badge")).toHaveCount(0);
});

test.describe("a Codex session", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  test.beforeEach(async ({ page }) => {
    await page.goto(`/s/${CODEX}`);
  });

  test("shows its prompt, tool calls, patch and reply, with injected context hidden", async ({ page }) => {
    await expect(page.getByRole("heading", { name: TITLE })).toBeVisible();
    await expect(page.locator("header").getByTestId("agent-badge")).toHaveText("Codex");
    await expect(page.locator('[data-kind="prompt"]')).toHaveCount(1);
    await expect(page.getByText("shell · npm test")).toBeVisible();
    await expect(page.getByText("apply_patch · src/cli.ts, src/count.ts")).toBeVisible();
    await expect(page.getByText("One test still fails")).toBeVisible();
    await expect(page.getByText("AGENTS.md instructions")).toHaveCount(0);
    // The failing test run is marked as an error.
    await expect(page.locator('[data-kind="tool_use"]').filter({ hasText: "npm test" }).getByText("Error")).toBeVisible();
  });

  test("copies codex resume and codex fork commands", async ({ page }) => {
    const copied = () => page.evaluate(() => navigator.clipboard.readText());
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("menuitem", { name: "Copy resume command" }).click();
    expect(await copied()).toBe(`cd /Users/demo/code/notes && codex resume ${CODEX}`);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("menuitem", { name: "Copy command to continue as a copy" }).click();
    expect(await copied()).toBe(`cd /Users/demo/code/notes && codex fork ${CODEX}`);
  });

  test("lists the files its patch changed", async ({ page }) => {
    const files = page.getByTestId("session-files");
    await expect(files).toContainText("2 files, 2 changed");
  });
});

test("search can keep only Codex sessions", async ({ page }) => {
  await page.goto("/search?app=codex");
  const list = page.getByTestId("session-list").getByRole("link");
  await expect(list).toHaveCount(1);
  await expect(list).toContainText(TITLE);
  await page.goto("/search?q=wordCount&tools=1&app=claude");
  await expect(page.getByText("No matches for “wordCount”")).toBeVisible();
});
