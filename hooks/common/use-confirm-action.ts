import { useState, useTransition } from "react";
import type { FormState } from "@/services/actions/form-state";

/**
 * State for a dialog that asks before running `action`: whether it is open, whether the action
 * is running, and what the action reported. The dialog can't be closed while it runs.
 */
export function useConfirmAction(action: () => Promise<FormState | void>) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [state, setState] = useState<FormState>({});

  const confirm = () =>
    start(async () => {
      const r = await action();
      setState(r ?? {});
      setOpen(false);
    });
  const onOpenChange = (next: boolean) => !pending && setOpen(next);

  return { open, onOpenChange, pending, state, confirm };
}
