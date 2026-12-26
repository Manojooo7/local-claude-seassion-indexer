// The commands that add Sessiondex's MCP server to Claude Code and Codex. Pure, so the
// Settings page and the tests share them.
import { quoteCmd, quotePosix } from "./resume";

/**
 * `claude mcp add` (or `codex mcp add`) for the server in `appDir`. On Windows, npm is a
 * .cmd script that a tool can't start directly, so it runs through cmd /c.
 */
export function mcpAddCommand(tool: "claude" | "codex", appDir: string, platform: NodeJS.Platform = process.platform): string {
  const win = platform === "win32";
  const q = win ? quoteCmd : quotePosix;
  const npm = win ? "cmd /c npm" : "npm";
  const scope = tool === "claude" ? " --scope user" : "";
  return `${tool} mcp add${scope} sessiondex -- ${npm} --prefix ${q(appDir)} run --silent mcp`;
}
