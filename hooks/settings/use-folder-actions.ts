import { useMemo } from "react";
import { forgetSource, removeSource, toggleSource } from "@/services/actions/folders";

/** Pause or resume, remove, and forget one session folder. */
export function useFolderActions(folderId: string) {
  return useMemo(
    () => ({
      toggle: toggleSource.bind(null, folderId),
      remove: removeSource.bind(null, folderId),
      forget: forgetSource.bind(null, folderId),
    }),
    [folderId]
  );
}
