import { useActionState } from "react";
import { addSource } from "@/services/actions/folders";

/** The add-folder form: its action, whether it is running, and what it reported. */
export function useAddFolder() {
  const [state, action, pending] = useActionState(addSource, {});
  return { state, action, pending };
}
