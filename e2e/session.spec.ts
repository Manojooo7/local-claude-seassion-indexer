import { test, expect } from "@playwright/test";
import { BIG, STRIPE } from "./paths";

test.describe("session view", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(`/s/${STRIPE}`);
  });

  test("shows the conversation with secrets masked", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Stripe webhook handler" })).toBeVisible();
    const prompt = page.locator('[data-kind="prompt"]');
    await expect(prompt).toContainText("Add a Stripe webhook handler");
    await expect(prompt).toContainText("STRIPE_SECRET_KEY=•••");
    await expect(page.locator("body")).not.toContainText("fake-key-for-testing");
    await expect(page.getByText("I'll add a webhook route")).toBeVisible();
  });

  test("tool calls are collapsed until opened", async ({ page }) => {
    const tool = page.locator('details[data-kind="tool_use"]');
    await expect(tool.locator("summary")).toContainText("Bash · Run webhook tests");
    await expect(page.getByText("PASS webhooks.test.ts")).toBeHidden();
    await tool.locator("summary").click();
    await expect(page.getByText("PASS webhooks.test.ts")).toBeVisible();
  });

  test("thinking and subagent messages are behind toggles", async ({ page }) => {
    await expect(page.locator('[data-kind="thinking"]')).toHaveCount(0);
    await expect(page.locator("[data-sidechain]")).toHaveCount(0);

    await page.getByRole("link", { name: "Thinking" }).click();
    await expect(page).toHaveURL(/thinking=1/);
    await expect(page.locator('[data-kind="thinking"]')).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Thinking" })).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("link", { name: "System & subagents" }).click();
    const sub = page.locator("[data-sidechain]");
    await expect(sub).toHaveCount(1); // one framed run, not one frame per message
    await expect(sub).toContainText("Subagent");
    await expect(sub).toContainText("Task from Claude");
    await expect(sub).toContainText("Find every place the code calls the Stripe API.");
    await expect(page.getByText("System message")).toBeVisible();
  });

  test.describe("copy", () => {
    test.use({ permissions: ["clipboard-read", "clipboard-write"] });
    test("copies the resume command", async ({ page }) => {
      await page.getByRole("button", { name: "Copy resume command" }).click();
      await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      expect(copied).toBe(`cd "/Users/demo/code/shop-api" && claude --resume ${STRIPE}`);
    });
  });
});

test("long sessions are paged", async ({ page }) => {
  await page.goto(`/s/${BIG}`);
  const pager = page.getByRole("navigation", { name: "Pages" }).first();
  await expect(pager).toContainText("Turns 1–150 of 400 · page 1 of 3");
  await expect(page.locator("section.turn")).toHaveCount(150);
  await expect(page.locator("section.turn").first()).toContainText("Prompt number 0 zebra0");

  await pager.getByRole("link", { name: "Later" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(pager).toContainText("Turns 151–300 of 400 · page 2 of 3");
  await expect(page.locator("section.turn").first()).toContainText("Prompt number 75 zebra75");

  await pager.getByRole("link", { name: "Later" }).click();
  await expect(page.locator("section.turn")).toHaveCount(100);
  await expect(pager.getByRole("button", { name: "Later" })).toBeDisabled();

  await pager.getByRole("link", { name: "Earlier" }).click();
  await expect(pager).toContainText("page 2 of 3");
});

test("unknown sessions show a 404", async ({ page }) => {
  const res = await page.goto("/s/does-not-exist");
  expect(res?.status()).toBe(404);
});
