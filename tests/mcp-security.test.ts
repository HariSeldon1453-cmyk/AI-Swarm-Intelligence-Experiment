import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { POST } from "../src/app/mcp/route";
import { MCP_MAX_REQUEST_BYTES, MCP_MAX_SOURCES } from "../src/mcp/limits";
import { earningsScenario } from "../src/scenarios/earnings";

function mcpRequest(body: string, headers?: Record<string, string>): Request {
  return new Request("https://example.test/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    body,
  });
}

function sourceFixture(overrides?: Record<string, unknown>) {
  return {
    kind: "docs",
    title: "Reference",
    url: "https://docs.example.test/policy",
    date: "2026-10-31",
    text: "Source text",
    ...overrides,
  };
}

function assertNoLeak(text: string) {
  expect(text).not.toMatch(/\n\s*at\s+/);
  expect(text.toLowerCase()).not.toContain("stack");
  expect(text).not.toContain("TypeError");
  expect(text).not.toContain("ReferenceError");
  expect(text).not.toContain("src/mcp");
}

describe("MCP security hardening", () => {
  it("rejects oversized payloads with HTTP 413 using Content-Length", async () => {
    const res = await POST(
      mcpRequest("{}", { "content-length": String(MCP_MAX_REQUEST_BYTES + 1) }),
    );
    const text = await res.text();
    expect(res.status).toBe(413);
    const json = JSON.parse(text) as { error: { code: number; message: string } };
    expect(json.error.code).toBe(-32600);
    expect(json.error.message).toBe("Payload too large");
    assertNoLeak(text);
  });

  it("rejects oversized payloads with HTTP 413 from actual body bytes", async () => {
    const body = `{"jsonrpc":"2.0","id":1,"method":"ping","pad":"${"x".repeat(MCP_MAX_REQUEST_BYTES)}"}`;
    expect(body.length).toBeGreaterThan(MCP_MAX_REQUEST_BYTES);
    const res = await POST(mcpRequest(body));
    const text = await res.text();
    expect(res.status).toBe(413);
    expect((JSON.parse(text) as { error: { message: string } }).error.message).toBe("Payload too large");
    assertNoLeak(text);
  });

  it("rejects a non-JSON Content-Type with HTTP 415", async () => {
    const res = await POST(
      new Request("https://example.test/mcp", {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
      }),
    );
    const text = await res.text();
    expect(res.status).toBe(415);
    expect((JSON.parse(text) as { error: { code: number } }).error.code).toBe(-32600);
    assertNoLeak(text);
  });

  it("rejects prototype pollution keys", async () => {
    for (const key of ["__proto__", "constructor", "prototype"]) {
      const res = await POST(
        mcpRequest(`{"jsonrpc":"2.0","id":1,"method":"ping","params":{"${key}":{"polluted":true}}}`),
      );
      const text = await res.text();
      expect(res.status).toBe(400);
      const json = JSON.parse(text) as { error: { code: number; message: string } };
      expect(json.error.code).toBe(-32600);
      expect(json.error.message).toContain("forbidden key");
      assertNoLeak(text);
    }
  });

  it("returns isError when sources exceed the maximum count", async () => {
    const sources = Array.from({ length: MCP_MAX_SOURCES + 1 }, (_, i) =>
      sourceFixture({ id: `s${i}`, url: `https://docs.example.test/policy/${i}` }),
    );
    const res = await POST(
      mcpRequest(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 7,
          method: "tools/call",
          params: {
            name: "sieve_compile",
            arguments: { query: earningsScenario.query, sources },
          },
        }),
      ),
    );
    const json = (await res.json()) as {
      result: { isError: boolean; content: Array<{ text: string }> };
    };
    expect(res.status).toBe(200);
    expect(json.result.isError).toBe(true);
    expect(json.result.content[0]?.text).toContain("sources exceeds the maximum count");
    assertNoLeak(JSON.stringify(json));
  });

  it("returns isError when query or source text exceeds field limits", async () => {
    const longQuery = await POST(
      mcpRequest(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 8,
          method: "tools/call",
          params: {
            name: "sieve_compile",
            arguments: {
              query: "q".repeat(2001),
              sources: [sourceFixture()],
            },
          },
        }),
      ),
    );
    const queryJson = (await longQuery.json()) as {
      result: { isError: boolean; content: Array<{ text: string }> };
    };
    expect(queryJson.result.isError).toBe(true);
    expect(queryJson.result.content[0]?.text).toContain("query exceeds the maximum length");

    const longText = await POST(
      mcpRequest(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 9,
          method: "tools/call",
          params: {
            name: "sieve_compile",
            arguments: {
              query: "revenue",
              sources: [sourceFixture({ text: "t".repeat(8001) })],
            },
          },
        }),
      ),
    );
    const textJson = (await longText.json()) as {
      result: { isError: boolean; content: Array<{ text: string }> };
    };
    expect(textJson.result.isError).toBe(true);
    expect(textJson.result.content[0]?.text).toContain("source text exceeds the maximum length");
  });

  it("returns isError when IR record count exceeds the bound", async () => {
    const lines = ["H v=1 q=bound nsrc=1 nrec=201", "$1 k=src t=docs"];
    for (let i = 0; i < 201; i++) {
      lines.push(`! $1 attr=a${i} val=1 c=0.5`);
    }
    const res = await POST(
      mcpRequest(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 10,
          method: "tools/call",
          params: {
            name: "sieve_selfcheck",
            arguments: { ir: `${lines.join("\n")}\n` },
          },
        }),
      ),
    );
    const json = (await res.json()) as {
      result: { isError: boolean; content: Array<{ text: string }> };
    };
    expect(json.result.isError).toBe(true);
    expect(json.result.content[0]?.text).toContain("maximum record count");
  });

  it("does not leak stack traces on malformed JSON-RPC", async () => {
    const res = await POST(mcpRequest("{not json"));
    const text = await res.text();
    expect(res.status).toBe(400);
    assertNoLeak(text);
    expect(JSON.parse(text)).toEqual({
      jsonrpc: "2.0",
      id: null,
      error: { code: -32700, message: "Parse error" },
    });
  });

  it("keeps MCP modules free of outbound fetch, eval, and dynamic Function", () => {
    const files = [
      "src/mcp/handler.ts",
      "src/mcp/tools.ts",
      "src/mcp/sanitize.ts",
      "src/mcp/http.ts",
      "src/mcp/limits.ts",
      "src/app/mcp/route.ts",
    ];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      expect(text).not.toMatch(/\bfetch\s*\(/);
      expect(text).not.toMatch(/\beval\s*\(/);
      expect(text).not.toMatch(/\bnew Function\b/);
    }
  });
});
