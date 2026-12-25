import { test, expect } from "@playwright/test";

test("only answers requests addressed to localhost", async ({ request, baseURL }) => {
  expect((await request.get("/")).status()).toBe(200);
  const res = await request.get(baseURL + "/", { headers: { host: "evil.example.com" } });
  expect(res.status()).toBe(403);
  expect(await res.text()).toContain("only serves localhost");
});
