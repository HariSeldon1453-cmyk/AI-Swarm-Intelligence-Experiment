import {
  MCP_LATEST_PROTOCOL_VERSION,
  MCP_MAX_REQUEST_BYTES,
  MCP_PROTOCOL_VERSIONS,
} from "./limits";
import {
  contentTypeIsJson,
  emptyResponse,
  jsonResponse,
  jsonRpcError,
  mcpHeaders,
} from "./http";
import { assertSafeJson, McpInputError } from "./sanitize";
import { callMcpTool, isKnownTool, MCP_TOOLS } from "./tools";

const SERVER_INFO = {
  name: "sieveir-sorin",
  version: "0.1.0",
} as const;

const SUPPORTED_VERSIONS = new Set<string>(MCP_PROTOCOL_VERSIONS);

type JsonRpcId = string | number | null;

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: JsonRpcId;
  method: string;
  params?: unknown;
}

function isJsonRpcId(value: unknown): value is JsonRpcId {
  return value === null || typeof value === "string" || typeof value === "number";
}

function negotiateProtocolVersion(requested: unknown): string {
  if (typeof requested === "string" && SUPPORTED_VERSIONS.has(requested)) {
    return requested;
  }
  return MCP_LATEST_PROTOCOL_VERSION;
}

function protocolVersionAllowed(req: Request): boolean {
  const header = req.headers.get("mcp-protocol-version");
  if (!header) return true;
  return SUPPORTED_VERSIONS.has(header);
}

async function readBoundedBody(
  req: Request,
): Promise<{ text: string } | { error: "payload_too_large" | "invalid_json" }> {
  const contentLength = Number(req.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MCP_MAX_REQUEST_BYTES) {
    return { error: "payload_too_large" };
  }
  if (!req.body) return { error: "invalid_json" };

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MCP_MAX_REQUEST_BYTES) {
        void reader.cancel().catch(() => undefined);
        return { error: "payload_too_large" };
      }
      chunks.push(value);
    }
  } catch {
    return { error: "invalid_json" };
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes) };
  } catch {
    return { error: "invalid_json" };
  }
}

function parseJsonRpc(text: string): unknown {
  return JSON.parse(text) as unknown;
}

function asRequest(value: unknown): JsonRpcRequest | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const msg = value as Record<string, unknown>;
  if (msg.jsonrpc !== "2.0") return null;
  if (typeof msg.method !== "string" || !msg.method) return null;
  if (msg.id !== undefined && !isJsonRpcId(msg.id)) return null;
  return {
    jsonrpc: "2.0",
    id: msg.id as JsonRpcId | undefined,
    method: msg.method,
    params: msg.params,
  };
}

function isNotification(msg: JsonRpcRequest): boolean {
  return msg.id === undefined;
}

function handleInitialize(id: JsonRpcId, params: unknown): Response {
  const requested =
    params && typeof params === "object" && !Array.isArray(params)
      ? (params as Record<string, unknown>).protocolVersion
      : undefined;
  return jsonResponse(
    {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: negotiateProtocolVersion(requested),
        capabilities: {
          tools: {},
        },
        serverInfo: SERVER_INFO,
        instructions:
          "Zero-key SieveIR tools: sieve_compile, sieve_selfcheck, and sieve_synthesize. No outbound network calls.",
      },
    },
    200,
  );
}

function handleToolsCall(id: JsonRpcId, params: unknown): Response {
  if (!params || typeof params !== "object" || Array.isArray(params)) {
    return jsonResponse(jsonRpcError(id, -32602, "Invalid params"), 200);
  }
  const body = params as Record<string, unknown>;
  if (typeof body.name !== "string" || !body.name) {
    return jsonResponse(jsonRpcError(id, -32602, "Invalid params"), 200);
  }
  if (!isKnownTool(body.name)) {
    return jsonResponse(jsonRpcError(id, -32602, "Unknown tool"), 200);
  }
  const result = callMcpTool(body.name, body.arguments);
  return jsonResponse(
    {
      jsonrpc: "2.0",
      id,
      result,
    },
    200,
  );
}

function dispatchRequest(msg: JsonRpcRequest): Response {
  const id = msg.id ?? null;
  switch (msg.method) {
    case "initialize":
      return handleInitialize(id, msg.params);
    case "ping":
      return jsonResponse({ jsonrpc: "2.0", id, result: {} }, 200);
    case "tools/list":
      return jsonResponse(
        {
          jsonrpc: "2.0",
          id,
          result: { tools: MCP_TOOLS },
        },
        200,
      );
    case "tools/call":
      return handleToolsCall(id, msg.params);
    default:
      return jsonResponse(jsonRpcError(id, -32601, "Method not found"), 200);
  }
}

export function handleMcpOptions(): Response {
  return emptyResponse(204);
}

export function handleMcpGet(): Response {
  return jsonResponse(
    {
      name: SERVER_INFO.name,
      version: SERVER_INFO.version,
      protocol: "mcp",
      transport: "streamable-http",
      endpoint: "/mcp",
      stateless: true,
      tools: MCP_TOOLS.map((tool) => tool.name),
      protocolVersions: [...MCP_PROTOCOL_VERSIONS],
    },
    200,
  );
}

export async function handleMcpPost(req: Request): Promise<Response> {
  try {
    if (!protocolVersionAllowed(req)) {
      return jsonResponse(jsonRpcError(null, -32600, "Unsupported protocol version"), 400);
    }
    if (!contentTypeIsJson(req)) {
      return jsonResponse(jsonRpcError(null, -32600, "Content-Type must include application/json"), 415);
    }

    const body = await readBoundedBody(req);
    if ("error" in body) {
      if (body.error === "payload_too_large") {
        return jsonResponse(jsonRpcError(null, -32600, "Payload too large"), 413);
      }
      return jsonResponse(jsonRpcError(null, -32700, "Parse error"), 400);
    }

    let parsed: unknown;
    try {
      parsed = parseJsonRpc(body.text);
    } catch {
      return jsonResponse(jsonRpcError(null, -32700, "Parse error"), 400);
    }

    try {
      assertSafeJson(parsed);
    } catch (err) {
      const message = err instanceof McpInputError ? err.message : "Invalid Request";
      return jsonResponse(jsonRpcError(null, -32600, message), 400);
    }

    if (Array.isArray(parsed)) {
      return jsonResponse(jsonRpcError(null, -32600, "Batch requests are not supported"), 400);
    }

    const msg = asRequest(parsed);
    if (!msg) {
      const id =
        parsed && typeof parsed === "object" && !Array.isArray(parsed) && isJsonRpcId((parsed as { id?: unknown }).id)
          ? ((parsed as { id: JsonRpcId }).id ?? null)
          : null;
      return jsonResponse(jsonRpcError(id, -32600, "Invalid Request"), 400);
    }

    if (isNotification(msg)) {
      return emptyResponse(202);
    }

    return dispatchRequest(msg);
  } catch {
    return jsonResponse(jsonRpcError(null, -32603, "Internal error"), 500);
  }
}

export function mcpMethodNotAllowed(): Response {
  return new Response(JSON.stringify(jsonRpcError(null, -32600, "Method not allowed")), {
    status: 405,
    headers: mcpHeaders({
      Allow: "GET, POST, OPTIONS",
      "Content-Type": "application/json; charset=utf-8",
    }),
  });
}
