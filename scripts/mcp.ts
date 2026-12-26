// Sessiondex as a local MCP server, so Claude Code (or another MCP client) can search your
// session history while it works. It talks over stdin/stdout and reads the same index the
// app uses; it never changes it. Start it with `npm run --silent mcp`, or add it to Claude Code:
//
//   claude mcp add --scope user sessiondex -- npm --prefix /path/to/sessiondex run --silent mcp
//
// stdout carries only protocol messages, so every log line goes to stderr.
import readline from "node:readline";
import { createHandler, parseLine } from "../lib/mcp-protocol";
import pkg from "../package.json";

for (const k of ["log", "info", "debug"] as const) console[k] = (...a: unknown[]) => console.error(...a);

async function main() {
  const { TOOLS, INSTRUCTIONS } = await import("../services/mcp-tools");
  const { dataHome } = await import("../services/config");
  const handle = createHandler({ name: "sessiondex", title: "Sessiondex", version: pkg.version, instructions: INSTRUCTIONS }, TOOLS);
  console.error(`Sessiondex MCP server ready. Index: ${dataHome()}`);

  const send = (msg: unknown) => process.stdout.write(JSON.stringify(msg) + "\n");
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  let pending = Promise.resolve();
  rl.on("line", (line) => {
    // One at a time, so answers go out in the order the requests came in.
    pending = pending.then(async () => {
      const parsed = parseLine(line);
      if (!parsed) return;
      if ("error" in parsed) {
        send(parsed.error);
        return;
      }
      const reply = await handle(parsed.msg);
      if (reply) send(reply);
    });
  });
  rl.on("close", () => pending.then(() => process.exit(0)));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
