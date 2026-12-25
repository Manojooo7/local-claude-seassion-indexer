import os from "node:os";
import path from "node:path";

/** Everything the e2e server reads and writes lives here, never in your real ~/.claude-history. */
export const E2E_ROOT = path.join(os.tmpdir(), "claude-history-e2e");
export const E2E_HOME = path.join(E2E_ROOT, "data");
export const E2E_LOGS = path.join(E2E_ROOT, "logs");
export const E2E_PORT = 3311;

export const STRIPE = "11111111-aaaa-4aaa-8aaa-000000000001";
export const BLOG = "22222222-bbbb-4bbb-8bbb-000000000002";
export const BIG = "33333333-cccc-4ccc-8ccc-000000000003";
export const EXTRA = "44444444-dddd-4ddd-8ddd-000000000004";
export const DOOMED = "55555555-eeee-4eee-8eee-000000000005";
