export const MCP_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version",
};

export const MCP_SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store",
};

export function mcpHeaders(extra?: Record<string, string>): Headers {
  const headers = new Headers({
    ...MCP_CORS_HEADERS,
    ...MCP_SECURITY_HEADERS,
    ...extra,
  });
  return headers;
}

export function jsonRpcError(
  id: string | number | null,
  code: number,
  message: string,
): { jsonrpc: "2.0"; id: string | number | null; error: { code: number; message: string } } {
  return {
    jsonrpc: "2.0",
    id,
    error: { code, message },
  };
}

export function jsonResponse(
  body: unknown,
  status: number,
  extra?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: mcpHeaders({
      "Content-Type": "application/json; charset=utf-8",
      ...extra,
    }),
  });
}

export function emptyResponse(status: number, extra?: Record<string, string>): Response {
  return new Response(null, {
    status,
    headers: mcpHeaders(extra),
  });
}

export function contentTypeIsJson(req: Request): boolean {
  const value = req.headers.get("content-type");
  if (!value) return false;
  return value.toLowerCase().includes("application/json");
}
