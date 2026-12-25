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

import { SidebarNav } from "../../components/sidebar-nav";
import { CopyButton } from "../../components/copy-button";
import { SearchForm } from "../../components/search-form";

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
  const fields = () => Object.fromEntries(new FormData(screen.getByRole("search") as HTMLFormElement));

  test("submits q, project and the tool-output switch as plain form fields", async () => {
    const user = userEvent.setup();
    render(<SearchForm q="webhook" project="" includeTools={false} projects={projects} />);
    expect(fields()).toEqual({ q: "webhook", project: "all" });
    await user.click(screen.getByRole("switch", { name: "Tool output" }));
    expect(fields()).toMatchObject({ q: "webhook", tools: "1" });
  });

  test("keeps the current filters", () => {
    render(<SearchForm q="x" project="abc" includeTools projects={projects} />);
    expect(fields()).toEqual({ q: "x", project: "abc", tools: "1" });
    expect(screen.getByRole("switch", { name: "Tool output" })).toBeChecked();
  });
});
