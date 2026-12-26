import "server-only";
import { readConfig } from "@/services/config";
import { redact } from "@/lib/redact";

/** Text as the user asked to see it: with secrets masked when "Hide secrets" is on. */
export function displayText(): (text: string) => string {
  return readConfig().redactSecrets ? redact : (t: string) => t;
}
