// @vitest-environment jsdom
import { expect, test } from "vitest";
import { render } from "@testing-library/react";
import { Snippet } from "../../components/common/snippet";
import { MARK_END, MARK_START } from "../../lib/markers";

test("turns marker characters into <mark>", () => {
  const { container } = render(<Snippet text={`Add a ${MARK_START}webhook${MARK_END} for ${MARK_START}Stripe${MARK_END}`} />);
  const marks = [...container.querySelectorAll("mark")].map((m) => m.textContent);
  expect(marks).toEqual(["webhook", "Stripe"]);
  expect(container.textContent).toBe("Add a webhook for Stripe");
});

test("an unclosed marker highlights to the end", () => {
  const { container } = render(<Snippet text={`cut ${MARK_START}off`} />);
  expect(container.querySelector("mark")?.textContent).toBe("off");
});

test("text is rendered as text, never as HTML", () => {
  const { container } = render(<Snippet text={`<img src=x onerror=alert(1)> ${MARK_START}hi${MARK_END}`} />);
  expect(container.querySelector("img")).toBeNull();
  expect(container.textContent).toContain("<img src=x onerror=alert(1)>");
});
