// @vitest-environment jsdom
import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { Markdown } from "../../components/common/markdown";

test("remote images are shown as a placeholder and never loaded", () => {
  const { container } = render(<Markdown text="Look: ![diagram](https://example.com/pixel.png?u=me)" />);
  expect(container.querySelector("img")).toBeNull();
  const placeholder = container.querySelector("[data-blocked-image]");
  expect(placeholder).toHaveTextContent("diagram · https://example.com/pixel.png?u=me");
});

test("links open in a new tab without a referrer", () => {
  render(<Markdown text="See [the docs](https://example.com/docs)." />);
  const link = screen.getByRole("link", { name: "the docs" });
  expect(link).toHaveAttribute("href", "https://example.com/docs");
  expect(link).toHaveAttribute("target", "_blank");
  expect(link.getAttribute("rel")).toContain("noreferrer");
});

test("javascript: links are neutralised", () => {
  render(<Markdown text="[click](javascript:alert(1))" />);
  expect(screen.getByText("click").getAttribute("href") ?? "").not.toMatch(/javascript:/i);
});

test("raw HTML is shown as text, not rendered", () => {
  const { container } = render(<Markdown text={'<img src="https://example.com/x.png"> <iframe src="https://example.com"></iframe>'} />);
  expect(container.querySelector("img, iframe")).toBeNull();
});
