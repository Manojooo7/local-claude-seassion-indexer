import { test, expect } from "@playwright/test";
import { BLOG } from "./paths";

// Runs before the session and settings specs, so it takes every mark off again at the end.
test("star, tag and note a session, then find it by star and tag", async ({ page }) => {
  await page.goto(`/s/${BLOG}`);
  const notes = page.getByTestId("session-notes");

  // Star
  await page.getByRole("button", { name: "Star this session" }).click();
  await expect(page.getByRole("button", { name: "Remove star" })).toHaveAttribute("aria-pressed", "true");

  // Tags: two at once, normalized
  await notes.getByRole("combobox", { name: "New tag" }).fill("Feeds, To Do");
  await notes.getByRole("combobox", { name: "New tag" }).press("Enter");
  const tags = notes.getByRole("list", { name: "Tags" });
  await expect(tags.getByRole("link")).toHaveText(["feeds", "to-do"]);
  await expect(notes.getByRole("combobox", { name: "New tag" })).toHaveValue("");

  // Note
  await notes.getByRole("button", { name: "Add a note" }).click();
  await notes.getByRole("textbox", { name: "Note" }).fill("Atom feed still to do.\nCheck dates.");
  await notes.getByRole("button", { name: "Save note" }).click();
  await expect(notes.getByTestId("note")).toHaveText("Atom feed still to do.\nCheck dates.");

  // Kept after a reload
  await page.reload();
  await expect(page.getByRole("button", { name: "Remove star" })).toBeVisible();
  await expect(notes.getByTestId("note")).toContainText("Atom feed still to do.");

  // The list shows the star and tags, and the filters find it
  await page.goto("/");
  const row = page.getByTestId("session-list").getByRole("link", { name: /RSS feed for blog/ });
  await expect(row.getByLabel("Starred")).toBeVisible();
  await expect(row.getByLabel("Has a note")).toBeVisible();
  await expect(row).toContainText("feeds");
  const filters = page.getByRole("navigation", { name: "Filter sessions" });
  await filters.getByRole("link", { name: /Starred/ }).click();
  await expect(page).toHaveURL(/\/starred$/);
  await expect(page.getByTestId("session-list").getByRole("link")).toHaveCount(1);
  await expect(page.getByTestId("session-list")).toContainText("RSS feed for blog");

  await page.getByRole("list", { name: "Tags" }).getByRole("link", { name: /to-do/ }).click();
  await expect(page).toHaveURL(/\/tags\/to-do$/);
  await expect(page.getByRole("heading", { name: "#to-do" })).toBeVisible();
  await expect(page.getByTestId("session-list").getByRole("link")).toHaveCount(1);

  // The export carries the tags and note
  const res = await page.request.get(`/s/${BLOG}/export`);
  const md = await res.text();
  expect(md).toContain("- Tags: `feeds`, `to-do`");
  expect(md).toContain("> Atom feed still to do.");

  // Take everything off again
  await page.goto(`/s/${BLOG}`);
  await page.getByRole("button", { name: "Remove star" }).click();
  await expect(page.getByRole("button", { name: "Star this session" })).toBeVisible();
  await notes.getByRole("button", { name: "Remove tag feeds" }).click();
  await expect(tags.getByRole("link")).toHaveText(["to-do"]);
  await notes.getByRole("button", { name: "Remove tag to-do" }).click();
  await expect(tags.getByRole("link")).toHaveCount(0);
  await notes.getByRole("button", { name: "Edit note" }).click();
  await notes.getByRole("textbox", { name: "Note" }).fill("");
  await notes.getByRole("button", { name: "Save note" }).click();
  await expect(notes.getByRole("button", { name: "Add a note" })).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Filter sessions" })).toHaveCount(0);
  await page.goto("/starred");
  await expect(page.getByText("Nothing starred yet")).toBeVisible();
});

test("a tag with no sessions shows an empty page", async ({ page }) => {
  await page.goto("/tags/nothing-here");
  await expect(page.getByText("No sessions with this tag")).toBeVisible();
});
