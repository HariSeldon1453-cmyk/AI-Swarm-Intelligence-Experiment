import { describe, expect, it } from "vitest";
import { GET, OPTIONS, POST } from "../src/app/mcp/route";
import { earningsScenario } from "../src/scenarios/earnings";
import { MCP_MAX_REQUEST_BYTES } from "../src/mcp/limits";

function mcpRequest(body: unknown, headers?: Record<string, string>): Request {
  return new Request("https://example.test/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

async function postJson(body: unknown, headers?: Record<string, string>) {
  const res = await POST(mcpRequest(body, headers));
  const text = await res.text();
  return {
    res,
    text,
    json: text ? (JSON.parse(text) as Record<string, unknown>) : null,
  };
}

function expectSafeHeaders(res: Response) {
  expect(res.headers.get("access-control-allow-origin")).toBe("*");
  expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  expect(res.headers.get("cache-control")).toBe("no-store");
}

describe("MCP /mcp transport", () => {
  it("returns endpoint metadata on GET", async () => {
    const res = GET();
    expect(res.status).toBe(200);
    expectSafeHeaders(res);
    const json = (await res.json()) as {
      transport: string;
      tools: string[];
      protocolVersions: string[];
    };
    expect(json.transport).toBe("streamable-http");
    expect(json.tools).toEqual(["sieve_compile", "sieve_selfcheck", "sieve_synthesize"]);
    expect(json.protocolVersions).toContain("2025-03-26");
    expect(json.protocolVersions).toContain("2024-11-05");
  });

  it("answers CORS preflight on OPTIONS", () => {
    const res = OPTIONS();
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("access-control-allow-methods")).toBe("GET, POST, OPTIONS");
    expect(res.headers.get("access-control-allow-headers")).toBe(
      "Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version",
    );
    expectSafeHeaders(res);
  });

  it("initializes with protocol versions 2025-03-26 and 2024-11-05", async () => {
    for (const protocolVersion of ["2025-03-26", "2024-11-05"]) {
      const { res, json } = await postJson({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion,
          capabilities: {},
          clientInfo: { name: "test-client", version: "0.0.1" },
        },
      });
      expect(res.status).toBe(200);
      expectSafeHeaders(res);
      expect(json?.result).toMatchObject({
        protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: "sieveir-sorin", version: "0.1.0" },
      });
    }
  });

  it("returns 202 with an empty body for notifications/initialized", async () => {
    const res = await POST(
      mcpRequest({
        jsonrpc: "2.0",
        method: "notifications/initialized",
      }),
    );
    expect(res.status).toBe(202);
    expect(await res.text()).toBe("");
    expectSafeHeaders(res);
  });

  it("responds to ping", async () => {
    const { res, json } = await postJson({ jsonrpc: "2.0", id: "p1", method: "ping" });
    expect(res.status).toBe(200);
    expect(json).toEqual({ jsonrpc: "2.0", id: "p1", result: {} });
  });

  it("lists the three tools with JSON Schemas", async () => {
    const { json } = await postJson({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    const tools = (json?.result as { tools: Array<{ name: string; inputSchema: { type: string } }> }).tools;
    expect(tools.map((tool) => tool.name)).toEqual([
      "sieve_compile",
      "sieve_selfcheck",
      "sieve_synthesize",
    ]);
    for (const tool of tools) {
      expect(tool.inputSchema.type).toBe("object");
    }
  });

  it("compiles, self-checks, and synthesizes the earnings fixture", async () => {
    const compiled = await postJson({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "sieve_compile",
        arguments: {
          query: earningsScenario.query,
          qid: earningsScenario.qid,
          asOf: earningsScenario.asOf,
          sources: earningsScenario.sources,
        },
      },
    });
    const compileResult = compiled.json?.result as {
      isError?: boolean;
      content: Array<{ type: string; text: string }>;
      structuredContent: { ir: string; metrics: { sieveTokens: number; rawTokens: number } };
    };
    expect(compileResult.isError).toBeFalsy();
    expect(compileResult.content[0]?.type).toBe("text");
    expect(compileResult.structuredContent.ir.startsWith("H v=1")).toBe(true);
    expect(compileResult.structuredContent.metrics.sieveTokens).toBeGreaterThan(0);
    expect(compileResult.structuredContent.metrics.rawTokens).toBeGreaterThan(
      compileResult.structuredContent.metrics.sieveTokens,
    );

    const checked = await postJson({
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: {
        name: "sieve_selfcheck",
        arguments: { ir: compileResult.structuredContent.ir },
      },
    });
    const checkResult = checked.json?.result as {
      isError?: boolean;
      structuredContent: { ir: string; report: { passed: boolean; attempts: number } };
    };
    expect(checkResult.isError).toBeFalsy();
    expect(checkResult.structuredContent.report.passed).toBe(true);
    expect(checkResult.structuredContent.report.attempts).toBeGreaterThanOrEqual(1);
    expect(checkResult.structuredContent.report.attempts).toBeLessThanOrEqual(3);

    const synthesized = await postJson({
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: {
        name: "sieve_synthesize",
        arguments: {
          query: earningsScenario.query,
          ir: checkResult.structuredContent.ir,
        },
      },
    });
    const synthResult = synthesized.json?.result as {
      isError?: boolean;
      structuredContent: {
        answer: string;
        conflicts: string[];
        gaps: string[];
        provenance: Array<{ ref: string }>;
      };
    };
    expect(synthResult.isError).toBeFalsy();
    expect(synthResult.structuredContent.answer.length).toBeGreaterThan(20);
    expect(synthResult.structuredContent.conflicts.length).toBeGreaterThan(0);
    expect(synthResult.structuredContent.provenance[0]?.ref).toBe("$1");
  });

  it("returns isError for invalid tool inputs instead of crashing", async () => {
    const { res, json } = await postJson({
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: { name: "sieve_compile", arguments: { query: "", sources: [] } },
    });
    expect(res.status).toBe(200);
    const result = json?.result as { isError: boolean; content: Array<{ text: string }> };
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("error");
  });

  it("returns a JSON-RPC error for malformed payloads", async () => {
    const malformed = await POST(mcpRequest("{"));
    expect(malformed.status).toBe(400);
    const parseError = (await malformed.json()) as { error: { code: number; message: string } };
    expect(parseError.error.code).toBe(-32700);

    const invalid = await postJson({ hello: "world" });
    expect(invalid.res.status).toBe(400);
    expect((invalid.json?.error as { code: number }).code).toBe(-32600);
  });
});

describe("MCP request size constant", () => {
  it("caps POST bodies at 128 KB", () => {
    expect(MCP_MAX_REQUEST_BYTES).toBe(128_000);
  });
});
