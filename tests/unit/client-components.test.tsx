// @vitest-environment jsdom
import { describe, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("next/navigation", () => ({ usePathname: () => "/p/abc" }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { SidebarNav } from "../../components/layout/sidebar-nav";
import { CopyButton } from "../../components/common/copy-button";
import { SearchForm } from "../../components/search/search-form";
import { parseSearch, extraFilterCount } from "../../lib/search-params";

describe("SidebarNav", () => {
  test("lists projects with counts and marks the current one", () => {
    render(
      <SidebarNav
        projects={[
          { id: "abc", name: "shop-api", cwd: "/code/shop-api", sessions: 3 },
          { id: "def", name: "blog", cwd: "?/code/blog", sessions: 1 },
        ]}
      />
    );
    const current = screen.getByRole("link", { name: /shop-api/ });
    expect(current).toHaveAttribute("aria-current", "page");
    expect(current).toHaveTextContent("3");
    expect(screen.getByRole("link", { name: /blog/ })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: /blog/ })).toHaveAttribute("title", "/code/blog"); // guess marker hidden
  });

  test("points to settings when nothing is indexed", () => {
    render(<SidebarNav projects={[]} />);
    expect(screen.getByText(/Nothing indexed yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add a folder" })).toHaveAttribute("href", "/settings");
  });
});

test("CopyButton copies and confirms", async () => {
  const user = userEvent.setup();
  const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  render(<CopyButton text="claude --resume 123" label="Copy resume command" />);
  await user.click(screen.getByRole("button", { name: "Copy resume command" }));
  expect(writeText).toHaveBeenCalledWith("claude --resume 123");
  expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
});

describe("SearchForm", () => {
  const projects = [{ id: "abc", name: "shop-api" }];
  const tools = [
    { name: "Bash", calls: 4 },
    { name: "Edit", calls: 2 },
  ];
  const fields = () => Object.fromEntries(new FormData(screen.getByRole("search") as HTMLFormElement));
  const form = (p: Parameters<typeof parseSearch>[0], tags: string[] = []) => {
    const current = parseSearch(p);
    return (
      <SearchForm current={current} activeFilters={extraFilterCount(current)} projects={projects} tools={tools} tags={tags} />
    );
  };
  const NONE = { tool: "any", file: "", since: "any" };

  test("submits q, project and the tool-output switch as plain form fields", async () => {
    const user = userEvent.setup();
    render(form({ q: "webhook" }));
    expect(fields()).toEqual({ q: "webhook", project: "all", ...NONE });
    await user.click(screen.getByRole("switch", { name: "Tool output" }));
    expect(fields()).toMatchObject({ q: "webhook", tools: "1" });
  });

  test("keeps the current filters", () => {
    render(form({ q: "x", project: "abc", tools: "1" }));
    expect(fields()).toEqual({ q: "x", project: "abc", tools: "1", ...NONE });
    expect(screen.getByRole("switch", { name: "Tool output" })).toBeChecked();
  });

  test("filters start closed, and open with a count and a clear link when one is on", () => {
    const { unmount } = render(form({ q: "x" }));
    expect(screen.getByTestId("search-filters")).not.toHaveAttribute("open");
    expect(screen.queryByRole("link", { name: "Clear filters" })).toBeNull();
    unmount();

    render(form({ q: "x", tools: "1", tool: "Edit", file: "src/app.ts", since: "7d", starred: "1", tag: "bug" }, ["bug"]));
    expect(screen.getByTestId("search-filters")).toHaveAttribute("open");
    expect(fields()).toEqual({
      q: "x",
      project: "all",
      tools: "1",
      tool: "Edit",
      file: "src/app.ts",
      since: "7d",
      starred: "1",
      tag: "bug",
    });
    // Clearing keeps the words and the first-row choices.
    expect(screen.getByRole("link", { name: "Clear filters" })).toHaveAttribute("href", "/search?q=x&tools=1");
  });

  test("the tag filter only shows once there are tags", () => {
    render(form({ q: "x" }));
    expect(screen.queryByRole("combobox", { name: "Tag" })).toBeNull();
  });
});
