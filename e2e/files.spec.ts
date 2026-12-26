import { test, expect } from "@playwright/test";
import { EDITS } from "./paths";

const CSS = "/Users/demo/shop/src/checkout.css";

test("the files view lists touched files and the sessions that touched each", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Files" }).click();
  await expect(page).toHaveURL(/\/files$/);
  const list = page.getByTestId("file-list").getByRole("link");
  await expect(list.filter({ hasText: "checkout.css" })).toContainText("changed in 1");
  await expect(list.filter({ hasText: "cart.ts" })).not.toContainText("changed");

  await page.getByRole("textbox", { name: "Filter files" }).fill("checkout");
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(page.getByRole("status")).toHaveText("1 file");
  await list.first().click();

  await expect(page).toHaveURL(`/files?path=${encodeURIComponent(CSS)}`);
  await expect(page.getByRole("heading", { name: "checkout.css" })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("1 session changed this file.");
  const sessions = page.getByTestId("session-list").getByRole("link");
  await expect(sessions).toHaveCount(1);
  await expect(sessions).toContainText("Checkout styles");
  await expect(sessions).toContainText("1 edit");
  await sessions.click();

  await expect(page).toHaveURL(new RegExp(`/s/${EDITS}`));
  const files = page.getByTestId("session-files");
  await expect(files).toContainText("2 files, 1 changed");
  await files.getByText("Files:").click();
  await files.getByRole("link", { name: /cart\.ts/ }).click();
  await expect(page.getByRole("heading", { name: "cart.ts" })).toBeVisible();
  await expect(page.getByTestId("session-list").getByRole("link")).toContainText("1 read");
});

test("no match and an unknown path say so", async ({ page }) => {
  await page.goto("/files?q=nothing-like-this");
  await expect(page.getByText("No files match")).toBeVisible();
  await page.goto(`/files?path=${encodeURIComponent("/nowhere/app.ts")}`);
  await expect(page.getByText("No session touched this file")).toBeVisible();
  await page.getByRole("link", { name: "Look for files named app.ts" }).click();
  await expect(page).toHaveURL(/\/files\?q=app\.ts$/);
});
