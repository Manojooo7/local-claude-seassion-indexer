import { test, expect } from "@playwright/test";
import { STRIPE } from "./paths";

test("home lists recent sessions and projects", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Recent sessions" })).toBeVisible();
  // Check for these sessions rather than an exact count: the settings tests add one,
  // and indexed sessions are kept on purpose, so a retry may see it.
  const list = page.getByTestId("session-list");
  for (const title of ["Long session", "RSS feed for blog", "Stripe webhook handler"]) {
    await expect(list.getByRole("link", { name: new RegExp(title) })).toBeVisible();
  }
  // Newest first: the long session (Dec 2) comes before the blog (Dec 1) and Stripe (Nov 20).
  const titles = await list.getByRole("link").allInnerTexts();
  const order = ["Long session", "RSS feed for blog", "Stripe webhook handler"].map((t) => titles.findIndex((x) => x.includes(t)));
  expect(order).toEqual([...order].sort((a, b) => a - b));

  const projects = page.getByRole("list", { name: "Projects" });
  for (const name of ["big", "blog", "shop-api"]) {
    await expect(projects.getByRole("link", { name: new RegExp(`^${name}\\s*1$`) })).toBeVisible();
  }
});

test("the UI uses icons, not emoji", async ({ page }) => {
  for (const url of ["/", "/settings", `/s/${STRIPE}?meta=1&thinking=1`, "/search?q=webhook"]) {
    await page.goto(url);
    const text = await page.locator("body").innerText();
    expect(text, url).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
  }
});

test("project page shows its sessions and searches within it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("list", { name: "Projects" }).getByRole("link", { name: /shop-api/ }).click();
  await expect(page.getByRole("heading", { name: "shop-api" })).toBeVisible();
  await expect(page.getByText("/Users/demo/code/shop-api")).toBeVisible();
  await expect(page.getByTestId("session-list").getByRole("link")).toHaveCount(1);
  await expect(page.getByRole("link", { name: /shop-api/ }).first()).toHaveAttribute("aria-current", "page");

  await page.getByRole("textbox", { name: "Search in shop-api" }).fill("webhook");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/search\?project=.+&q=webhook/);
  await expect(page.getByTestId("search-results").getByRole("listitem")).toHaveCount(2);
});

test("theme can be switched and is remembered", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Theme" }).first().click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: "Theme" }).first().click();
  await page.getByRole("menuitemradio", { name: "Light" }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

test("follows the system theme by default", async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: "dark" });
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await ctx.close();
});
