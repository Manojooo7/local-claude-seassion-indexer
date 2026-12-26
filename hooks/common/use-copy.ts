import { useState } from "react";

/** Copies text to the clipboard and reports `copied` for a moment afterwards. */
export function useCopy(text: string, showFor = 1500) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), showFor);
  };
  return { copied, copy };
}
