import { test, expect } from "@playwright/test";
import { BIG, STRIPE } from "./paths";

test("browsing every page only ever talks to this app", async ({ page, baseURL }) => {
  const appHost = new URL(baseURL!).host;
  const offDevice: string[] = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (!["data:", "blob:"].includes(url.protocol) && url.host !== appHost) offDevice.push(req.url());
  });

  for (const path of [
    "/",
    "/search?q=webhook&tools=1",
    "/settings",
    `/s/${STRIPE}?thinking=1&meta=1`,
    `/s/${BIG}`, // contains a remote image and an external link
    `/s/${BIG}?page=3`,
  ]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  expect(offDevice).toEqual([]);
});

test("remote images in messages are not loaded", async ({ page }) => {
  await page.goto(`/s/${BIG}`);
  const placeholder = page.locator("[data-blocked-image]");
  await expect(placeholder).toHaveCount(1);
  await expect(placeholder).toContainText("https://example.com/pixel.png");
  await expect(page.locator('img[src*="example.com"]')).toHaveCount(0);

  const link = page.getByRole("link", { name: "the docs" });
  await expect(link).toHaveAttribute("rel", /noreferrer/);
});

test("the browser blocks any request to another host", async ({ page }) => {
  const res = await page.goto("/");
  const headers = res!.headers();
  expect(headers["content-security-policy"]).toContain("default-src 'self'");
  expect(headers["content-security-policy"]).toContain("connect-src 'self'");
  expect(headers["referrer-policy"]).toBe("no-referrer");
  expect(headers["x-powered-by"]).toBeUndefined();

  // Even code running in the page cannot reach out: the policy refuses it.
  const outcome = await page.evaluate(async () => {
    try {
      await fetch("https://example.com/collect", { method: "POST", body: "x" });
      return "sent";
    } catch {
      return "blocked";
    }
  });
  expect(outcome).toBe("blocked");
});
