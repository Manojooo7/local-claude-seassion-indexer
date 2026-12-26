import os from "node:os";
import path from "node:path";

/** Everything the e2e server reads and writes lives here, never in your real ~/.sessiondex. */
export const E2E_ROOT = path.join(os.tmpdir(), "sessiondex-e2e");
export const E2E_HOME = path.join(E2E_ROOT, "data");
export const E2E_LOGS = path.join(E2E_ROOT, "logs");
export const E2E_PORT = 3311;

export const STRIPE = "11111111-aaaa-4aaa-8aaa-000000000001";
export const BLOG = "22222222-bbbb-4bbb-8bbb-000000000002";
export const BIG = "33333333-cccc-4ccc-8ccc-000000000003";
export const EXTRA = "44444444-dddd-4ddd-8ddd-000000000004";
export const DOOMED = "55555555-eeee-4eee-8eee-000000000005";
export const GONE = "66666666-ffff-4fff-8fff-000000000006"; // indexed, then its log deleted
export const EDITS = "77777777-abab-4bab-8bab-000000000007"; // edits files, for the search filters
export const CODEX = "88888888-cdcd-4cdc-8cdc-000000000008"; // fixtures/codex: a Codex CLI session
