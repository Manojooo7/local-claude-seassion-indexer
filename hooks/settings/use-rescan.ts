import { useActionState } from "react";
import { rescan } from "@/services/actions/folders";
import type { FormState } from "@/services/actions/form-state";

/** Scans every folder now and reports how it went. */
export function useRescan() {
  const [state, action, pending] = useActionState<FormState>(rescan, {});
  return { state, action, pending };
}
