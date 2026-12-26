import { test, expect } from "@playwright/test";

test("stats show sessions, the most-used tools and tokens", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Stats" }).click();
  await expect(page).toHaveURL(/\/stats$/);
  await expect(page.getByRole("heading", { name: "Stats" })).toBeVisible();

  // The fixtures are older than the default 30 days: show all of them.
  await page.getByRole("combobox", { name: "Time range" }).click();
  await page.getByRole("option", { name: "All time" }).click();
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page).toHaveURL(/range=all/);
  await expect(page.getByRole("heading", { name: "Sessions per day" })).toBeVisible();

  // Only the shop session (1,200 + 300 + 4,000 + 20,000) and the Codex session (5,400 + 3,600,
  // its repeated token count counted once) logged token usage.
  await expect(page.getByTestId("stat-tokens")).toContainText("34.5K");
  await expect(page.getByTestId("tokens-cacheRead")).toContainText("25K");
  await expect(page.getByTestId("model-table")).toContainText("claude-opus-5-5");
  await expect(page.getByTestId("model-table")).toContainText("gpt-5.5-codex");
  await expect(page.getByText(/logged no token usage/)).toBeVisible();

  const tools = page.getByTestId("tools-chart");
  // Claude Code's Bash and Codex's shell each ran twice, so they lead the chart.
  await expect(tools.getByRole("listitem").nth(0)).toContainText(/Bash|shell/);
  await expect(tools.getByRole("listitem").nth(1)).toContainText(/Bash|shell/);
  await tools.getByRole("link", { name: "Edit" }).click();
  await expect(page).toHaveURL(/\/search\?tool=Edit/);
  await expect(page.getByTestId("session-list").getByRole("link")).toContainText("Checkout styles");
});

test("a day's column shows its count on focus", async ({ page }) => {
  await page.goto("/stats?range=all");
  const chart = page.getByTestId("sessions-chart");
  const busiest = chart.locator("li[data-value='1']").last();
  await busiest.focus();
  await expect(busiest.getByRole("tooltip")).toBeVisible();
  await chart.getByText("Show as table").click();
  await expect(chart.getByRole("table")).toBeVisible();
});

test("a range with nothing in it still shows the page", async ({ page }) => {
  await page.goto("/stats?range=7d");
  await expect(page.getByTestId("stat-sessions")).toContainText("0");
  await expect(page.getByText("No tool calls in this range.")).toBeVisible();
});
