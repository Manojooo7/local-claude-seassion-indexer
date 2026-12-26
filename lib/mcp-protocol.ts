/**
 * A small Model Context Protocol server: JSON-RPC 2.0 messages, one per line, as the stdio
 * transport sends them. It offers tools only, which is all Sessiondex needs, so it has no
 * dependencies. Pure: the caller reads and writes the messages, which keeps it testable.
 *
 * Spec: https://modelcontextprotocol.io/specification
 */

/** Protocol versions this server speaks, newest first. */
export const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

export type JsonSchema = {
  type: "object";
  properties: Record<string, { type: "string" | "number" | "integer" | "boolean"; description?: string; enum?: string[]; minimum?: number; maximum?: number }>;
  required?: string[];
  additionalProperties?: boolean;
};

export type ToolResult = { text: string; isError?: boolean };

export type Tool = {
  name: string;
  title: string;
  description: string;
  inputSchema: JsonSchema;
  run: (args: Record<string, unknown>) => ToolResult | Promise<ToolResult>;
};

export type ServerInfo = { name: string; title?: string; version: string; instructions?: string };

type Message = { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };
type Response = { jsonrpc: "2.0"; id: string | number | null; result?: unknown; error?: { code: number; message: string } };

export const ERRORS = { parse: -32700, invalidRequest: -32600, methodNotFound: -32601, invalidParams: -32602, internal: -32603 };

/**
 * Checks arguments against a tool's schema: required fields, types, enums and ranges.
 * Returns what is wrong, or null. Unknown fields are reported too, so a misspelt filter
 * isn't silently ignored.
 */
export function checkArgs(schema: JsonSchema, args: Record<string, unknown>): string | null {
  for (const key of schema.required ?? []) if (args[key] === undefined || args[key] === null) return `"${key}" is required.`;
  for (const [key, value] of Object.entries(args)) {
    const spec = schema.properties[key];
    if (!spec) return `Unknown argument "${key}". Known: ${Object.keys(schema.properties).join(", ")}.`;
    if (value === undefined || value === null) continue;
    const ok =
      spec.type === "integer" ? Number.isInteger(value) : spec.type === "number" ? typeof value === "number" && Number.isFinite(value) : typeof value === spec.type;
    if (!ok) return `"${key}" must be ${spec.type === "integer" ? "an integer" : `a ${spec.type}`}.`;
    if (spec.enum && !spec.enum.includes(value as string)) return `"${key}" must be one of: ${spec.enum.join(", ")}.`;
    if (typeof value === "number") {
      if (spec.minimum !== undefined && value < spec.minimum) return `"${key}" must be at least ${spec.minimum}.`;
      if (spec.maximum !== undefined && value > spec.maximum) return `"${key}" must be at most ${spec.maximum}.`;
    }
  }
  return null;
}

/** Returns a function that answers one parsed message, or null for a notification. */
export function createHandler(info: ServerInfo, tools: Tool[]) {
  const byName = new Map(tools.map((t) => [t.name, t]));

  async function call(method: string, params: Record<string, unknown>): Promise<unknown> {
    switch (method) {
      case "initialize": {
        const asked = params.protocolVersion;
        const protocolVersion = typeof asked === "string" && PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0];
        return {
          protocolVersion,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: info.name, title: info.title, version: info.version },
          ...(info.instructions ? { instructions: info.instructions } : {}),
        };
      }
      case "ping":
        return {};
      case "tools/list":
        return {
          tools: tools.map((t) => ({
            name: t.name,
            title: t.title,
            description: t.description,
            inputSchema: t.inputSchema,
            annotations: { title: t.title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
          })),
        };
      case "tools/call": {
        const tool = typeof params.name === "string" ? byName.get(params.name) : undefined;
        if (!tool) throw Object.assign(new Error(`Unknown tool: ${String(params.name)}`), { code: ERRORS.invalidParams });
        const args = params.arguments ?? {};
        if (typeof args !== "object" || Array.isArray(args)) return toolResult({ text: "Arguments must be an object.", isError: true });
        const problem = checkArgs(tool.inputSchema, args as Record<string, unknown>);
        if (problem) return toolResult({ text: problem, isError: true });
        try {
          return toolResult(await tool.run(args as Record<string, unknown>));
        } catch (e) {
          return toolResult({ text: `Sessiondex could not answer: ${e instanceof Error ? e.message : String(e)}`, isError: true });
        }
      }
      default:
        throw Object.assign(new Error(`Method not found: ${method}`), { code: ERRORS.methodNotFound });
    }
  }

  async function one(msg: Message): Promise<Response | null> {
    const hasId = msg && typeof msg === "object" && "id" in msg && msg.id !== undefined;
    const id = hasId && (typeof msg.id === "string" || typeof msg.id === "number") ? msg.id : null;
    if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
      // A response from the client (we send no requests) or something malformed.
      if (msg && typeof msg === "object" && ("result" in msg || "error" in msg)) return null;
      return { jsonrpc: "2.0", id, error: { code: ERRORS.invalidRequest, message: "Invalid request" } };
    }
    if (!hasId) return null; // notifications, such as notifications/initialized, need no answer
    const params = msg.params && typeof msg.params === "object" ? (msg.params as Record<string, unknown>) : {};
    try {
      return { jsonrpc: "2.0", id, result: await call(msg.method, params) };
    } catch (e) {
      const code = (e as { code?: number }).code ?? ERRORS.internal;
      return { jsonrpc: "2.0", id, error: { code, message: e instanceof Error ? e.message : String(e) } };
    }
  }

  /** Answers a message, or a batch of them (older protocol versions allow batches). */
  return async function handle(msg: unknown): Promise<Response | Response[] | null> {
    if (Array.isArray(msg)) {
      const out = (await Promise.all(msg.map((m) => one(m as Message)))).filter((r): r is Response => r !== null);
      return out.length ? out : null;
    }
    return one(msg as Message);
  };
}

function toolResult(r: ToolResult) {
  return { content: [{ type: "text", text: r.text }], isError: Boolean(r.isError) };
}

/** Parses one line of the stdio stream. A line that isn't JSON gets a parse error back. */
export function parseLine(line: string): { msg: unknown } | { error: Response } | null {
  if (!line.trim()) return null;
  try {
    return { msg: JSON.parse(line) };
  } catch {
    return { error: { jsonrpc: "2.0", id: null, error: { code: ERRORS.parse, message: "Parse error" } } };
  }
}
