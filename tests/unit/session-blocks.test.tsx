// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { Block, type BlockProps } from "../../components/session/session-blocks";
import type { OutlineRow } from "../../lib/turns";

const row = (o: Partial<OutlineRow>): OutlineRow => ({
  rowid: 1,
  uuid: "u",
  role: "assistant",
  kind: "text",
  tool_name: null,
  tool_use_id: null,
  is_error: 0,
  is_sidechain: 0,
  ts: Date.parse("2026-11-20T09:00:00Z"),
  ...o,
});
const props = (o: Partial<BlockProps>): BlockProps => ({ b: row({}), text: "", resultText: "", clean: (t) => t, ...o });

describe("prompt", () => {
  test("labels the person's prompt", () => {
    render(<Block {...props({ b: row({ kind: "prompt", role: "user" }), text: "Fix **it**" })} />);
    expect(screen.getByText(/^You/)).toBeInTheDocument();
    expect(screen.getByText("it").tagName).toBe("STRONG"); // markdown rendered
  });

  test("inside a subagent run it is the task Claude handed over", () => {
    render(<Block {...props({ b: row({ kind: "prompt", role: "user" }), text: "Find X", sidechain: true })} />);
    expect(screen.getByText(/^Task from Claude/)).toBeInTheDocument();
    expect(screen.queryByText(/^You/)).toBeNull();
  });

  test("raw HTML in a message is not rendered", () => {
    const { container } = render(<Block {...props({ b: row({ kind: "text" }), text: "<script>alert(1)</script> hi" })} />);
    expect(container.querySelector("script")).toBeNull();
  });
});

describe("tool call", () => {
  const tool = row({ rowid: 10, kind: "tool_use", tool_name: "Bash", tool_use_id: "t1" });
  const result = row({ rowid: 11, kind: "tool_result", role: "user", tool_use_id: "t1" });
  const input = JSON.stringify({ command: "npm test", description: "Run tests" });

  test("shows a one-line label and stays closed by default", () => {
    const { container } = render(<Block {...props({ b: tool, text: input, result, resultText: "PASS" })} />);
    expect(screen.getByText("Bash · Run tests")).toBeInTheDocument();
    expect(container.querySelector("details")).not.toHaveAttribute("open");
    expect(container.querySelector("#b-11")).toHaveTextContent("PASS");
  });

  test("opens when a search result points at its output", () => {
    const { container } = render(<Block {...props({ b: tool, text: input, result, resultText: "PASS", target: 11 })} />);
    expect(container.querySelector("details")).toHaveAttribute("open");
  });

  test("flags errors and missing results", () => {
    const { rerender } = render(
      <Block {...props({ b: tool, text: input, result: { ...result, is_error: 1 }, resultText: "boom" })} />
    );
    expect(screen.getByText("Error")).toBeInTheDocument();
    rerender(<Block {...props({ b: tool, text: input })} />);
    expect(screen.getByText("no result")).toBeInTheDocument();
  });

  test("applies the redaction function to input and output", () => {
    render(
      <Block
        {...props({ b: tool, text: '{"command":"echo SECRET"}', result, resultText: "SECRET", clean: (t) => t.replaceAll("SECRET", "•••") })}
      />
    );
    expect(document.body.textContent).not.toContain("SECRET");
  });
});

test("thinking opens when targeted", () => {
  const { container } = render(<Block {...props({ b: row({ rowid: 5, kind: "thinking" }), text: "hmm", target: 5 })} />);
  expect(screen.getByText("Thinking")).toBeInTheDocument();
  expect(container.querySelector("details#b-5")).toHaveAttribute("open");
});
