// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfirmAction } from "../../components/common/confirm-action";

const setup = (action: () => Promise<{ ok?: string; error?: string } | void>) =>
  render(
    <ConfirmAction action={action} title="Delete this session?" description={<p>The log is not touched.</p>} confirmLabel="Delete session">
      Delete
    </ConfirmAction>
  );

test("asks first and does nothing on cancel", async () => {
  const user = userEvent.setup();
  const action = vi.fn().mockResolvedValue(undefined);
  setup(action);
  await user.click(screen.getByRole("button", { name: "Delete" }));
  const dialog = screen.getByRole("alertdialog", { name: "Delete this session?" });
  expect(dialog).toHaveTextContent("The log is not touched.");
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(action).not.toHaveBeenCalled();
});

test("runs the action on confirm and shows its result", async () => {
  const user = userEvent.setup();
  const action = vi.fn().mockResolvedValue({ ok: "Deleted 2 sessions from the index." });
  setup(action);
  await user.click(screen.getByRole("button", { name: "Delete" }));
  await user.click(screen.getByRole("button", { name: "Delete session" }));
  expect(action).toHaveBeenCalledTimes(1);
  expect(await screen.findByRole("status")).toHaveTextContent("Deleted 2 sessions from the index.");
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

test("shows an error the action returns", async () => {
  const user = userEvent.setup();
  setup(vi.fn().mockResolvedValue({ error: "Remove the folder in Settings first." }));
  await user.click(screen.getByRole("button", { name: "Delete" }));
  await user.click(screen.getByRole("button", { name: "Delete session" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Remove the folder in Settings first.");
});
