import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { BIG, E2E_LOGS, GONE, STRIPE } from "./paths";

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

  test.describe("continue", () => {
    test.use({ permissions: ["clipboard-read", "clipboard-write"] });
    const copied = (page: import("@playwright/test").Page) => page.evaluate(() => navigator.clipboard.readText());

    test("copies the resume command", async ({ page }) => {
      await page.getByRole("button", { name: "Continue" }).click();
      await page.getByRole("menuitem", { name: "Copy resume command" }).click();
      await expect(page.getByRole("status")).toHaveText("Copied the command to resume.");
      expect(await copied(page)).toBe(`cd /Users/demo/code/shop-api && claude --resume ${STRIPE}`);
    });

    test("copies the command to continue as a copy", async ({ page }) => {
      await page.getByRole("button", { name: "Continue" }).click();
      await page.getByRole("menuitem", { name: "Copy command to continue as a copy" }).click();
      expect(await copied(page)).toBe(`cd /Users/demo/code/shop-api && claude --resume ${STRIPE} --fork-session`);
    });

    test("offers to open a terminal", async ({ page }) => {
      // Not clicked: that would open a real terminal on the machine running the tests.
      await page.getByRole("button", { name: "Continue" }).click();
      await expect(page.getByRole("menuitem", { name: "Resume in a terminal" })).toBeVisible();
      await expect(page.getByRole("menuitem", { name: "Continue as a copy in a terminal" })).toBeVisible();
    });

    test("a log outside Claude Code's folder resumes from its path", async ({ page }) => {
      await page.goto(`/s/${BIG}`);
      await page.getByRole("button", { name: "Continue" }).click();
      await page.getByRole("menuitem", { name: "Copy resume command" }).click();
      const file = path.join(E2E_LOGS, "big", "-Users-demo-big", `${BIG}.jsonl`);
      expect(await copied(page)).toBe(`cd /Users/demo/big && claude --resume ${file}`);
    });

    test("writes a handoff note with secrets masked", async ({ page }) => {
      await page.getByRole("button", { name: "Continue" }).click();
      await page.getByRole("menuitem", { name: "Start fresh with a handoff note" }).click();
      await expect(page).toHaveURL(`/s/${STRIPE}/handoff`);
      const note = page.locator("[data-handoff]");
      await expect(note).toContainText("# Handoff from an earlier Claude Code session");
      await expect(note).toContainText("Add a Stripe webhook handler");
      await expect(note).toContainText("STRIPE_SECRET_KEY=•••");
      await expect(note).not.toContainText("fake-key-for-testing");
      await page.getByRole("button", { name: "Copy note" }).click();
      expect(await copied(page)).toContain("- Project folder: `/Users/demo/code/shop-api`");
    });
  });
});

test("exports the session as Markdown with secrets masked", async ({ page }) => {
  await page.goto(`/s/${STRIPE}`);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^stripe-webhook-handler-[0-9a-f]{8}\.md$/);
  const md = fs.readFileSync(await file.path(), "utf8");
  expect(md).toMatch(/^# Stripe webhook handler\n/);
  expect(md).toContain("- Project folder: `/Users/demo/code/shop-api`");
  expect(md).toContain("Add a Stripe webhook handler");
  expect(md).toContain("STRIPE_SECRET_KEY=•••");
  expect(md).not.toContain("fake-key-for-testing");
  expect(md).toContain("<summary>Tool: Bash · Run webhook tests</summary>");
  expect(md).toContain("PASS webhooks.test.ts");
  // Thinking and subagents follow the page's toggles.
  expect(md).not.toContain("## Subagent");

  await page.goto(`/s/${STRIPE}?thinking=1&meta=1`);
  await expect(page.getByRole("link", { name: "Export" })).toHaveAttribute("href", `/s/${STRIPE}/export?thinking=1&meta=1`);
  const res = await page.request.get(`/s/${STRIPE}/export?thinking=1&meta=1`);
  expect(res.headers()["content-type"]).toContain("text/markdown");
  const all = await res.text();
  expect(all).toContain("> **Thinking**");
  expect(all).toContain("## Subagent");
});

test("exporting an unknown session is a 404", async ({ request }) => {
  expect((await request.get("/s/does-not-exist/export")).status()).toBe(404);
});

test("a session whose log is gone can only be handed off", async ({ page }) => {
  await page.goto(`/s/${GONE}`);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("The original log is gone")).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /terminal|command/ })).toHaveCount(0);
  await page.getByRole("menuitem", { name: "Start fresh with a handoff note" }).click();
  await expect(page.locator("[data-handoff]")).toContainText("Write the release notes");
  await expect(page.locator("[data-handoff]")).toContainText("> Drafted them in NOTES.md.");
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
