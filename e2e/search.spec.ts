import { test, expect } from "@playwright/test";

test("finds prompts and replies with highlighted words", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Search history" }).fill("webhook");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=webhook/);
  const results = page.getByTestId("search-results").getByRole("listitem");
  await expect(results).toHaveCount(2);
  await expect(page.getByRole("status")).toHaveText("2 matches");
  await expect(results.locator("mark").first()).toHaveText("webhook");
  await expect(results.filter({ hasText: "Your prompt" })).toContainText("STRIPE_SECRET_KEY=•••");
  // markdown markers are stripped from snippets
  await expect(results.filter({ hasText: "Claude" }).first()).not.toContainText("**");
});

test("a result opens the session at the matching message", async ({ page }) => {
  await page.goto("/search?q=RSS");
  await page.getByTestId("search-results").getByRole("link").first().click();
  await expect(page).toHaveURL(/\/s\/.+\?block=\d+#b-\d+/);
  const id = new URL(page.url()).hash;
  await expect(page.locator(id)).toBeInViewport();
  expect(await page.locator(id).evaluate((el) => el.matches(":target"))).toBe(true);
});

test("tool output is searchable and opens the tool call", async ({ page }) => {
  await page.goto("/search?q=PASS");
  await expect(page.getByText("No matches for “PASS”")).toBeVisible();
  await expect(page.getByText("turn on tool output")).toBeVisible();

  await page.getByRole("switch", { name: "Tool output" }).click();
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/tools=1/);
  const hit = page.getByTestId("search-results").getByRole("listitem").filter({ hasText: "Tool output" });
  await expect(hit).toHaveCount(1);
  await hit.getByRole("link").click();

  const tool = page.locator('details[data-kind="tool_use"]');
  await expect(tool).toHaveAttribute("open", "");
  await expect(page.getByText("PASS webhooks.test.ts")).toBeInViewport();
});

test("a subagent match turns on the subagent view", async ({ page }) => {
  await page.goto("/search?q=idempotency");
  await page.getByTestId("search-results").getByRole("link").first().click();
  await expect(page.locator("[data-sidechain]")).toBeVisible();
  await expect(page.getByText(/refund idempotency key/)).toBeInViewport();
});

test("filters by project", async ({ page }) => {
  await page.goto("/search?q=number");
  await expect(page.getByTestId("search-results").getByRole("listitem").first()).toContainText("Long session");

  await page.getByRole("combobox", { name: "Project" }).click();
  await page.getByRole("option", { name: "blog" }).click();
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("No matches for “number”")).toBeVisible();
});

test("prefix search with *", async ({ page }) => {
  await page.goto("/search?q=zebra19*");
  // zebra19 and zebra190–199
  await expect(page.getByRole("status")).toHaveText("11 matches");
});

test("filters by tool used and by file changed", async ({ page }) => {
  await page.goto("/search?q=checkout");
  const results = page.getByTestId("search-results").getByRole("listitem");
  await expect(results.filter({ hasText: "Checkout styles" }).first()).toBeVisible();

  const filters = page.getByTestId("search-filters");
  await expect(filters).not.toHaveAttribute("open", "");
  await filters.getByText("Filters").click();
  await page.getByRole("combobox", { name: "Tool used" }).click();
  await page.getByRole("option", { name: /^Edit/ }).click();
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/tool=Edit/);
  await expect(results).not.toHaveCount(0);
  for (const r of await results.all()) await expect(r).toContainText("Checkout styles");
  await expect(filters).toHaveAttribute("open", "");

  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/search\?q=checkout$/);
  await expect(filters).not.toHaveAttribute("open", "");
  await filters.getByText("Filters").click();
  await page.getByRole("textbox", { name: "File changed" }).fill("webhooks/stripe");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("No matches for “checkout”")).toBeVisible();
  await expect(page.getByText("turn a filter off")).toBeVisible();
});

test("filters with no words list the matching sessions", async ({ page }) => {
  await page.goto("/search?file=checkout.css");
  await expect(page.getByRole("status")).toHaveText("1 session matching the filters");
  const list = page.getByTestId("session-list").getByRole("link");
  await expect(list).toHaveCount(1);
  await expect(list).toContainText("Checkout styles");

  await page.goto("/search?tool=Bash");
  await expect(page.getByTestId("session-list").getByRole("link")).toContainText(["Stripe webhook handler"]);
});
