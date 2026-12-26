import { savePreferences } from "@/services/actions/folders";

/** Saves the preferences form: hiding secrets and the rescan interval. */
export function usePreferences() {
  return { save: savePreferences };
}
