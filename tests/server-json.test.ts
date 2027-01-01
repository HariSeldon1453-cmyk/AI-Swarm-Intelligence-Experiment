import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("server.json MCP registry manifest", () => {
  const raw = readFileSync("server.json", "utf8");
  const manifest = JSON.parse(raw) as {
    $schema: string;
    name: string;
    description: string;
    version: string;
    repository: { url: string; source: string };
    remotes: Array<{ type: string; url: string }>;
  };

  it("matches the official registry schema fields for a remote server", () => {
    expect(manifest.$schema).toBe(
      "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
    );
    expect(manifest.name).toMatch(/^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/);
    expect(manifest.name).toBe("io.github.hariseldon1453-cmyk/sieveir-sorin");
    expect(manifest.version).toBe("0.1.0");
    expect(manifest.description.length).toBeGreaterThan(0);
    expect(manifest.description.length).toBeLessThanOrEqual(100);
    expect(manifest.description).not.toMatch(/Built for/i);
    expect(manifest.description.toLowerCase()).not.toContain("semi-language");
    expect(manifest.repository).toEqual({
      url: "https://github.com/HariSeldon1453-cmyk/sieveir-sorin",
      source: "github",
    });
    expect(manifest.remotes).toEqual([
      {
        type: "streamable-http",
        url: "https://sieveir-sorin.pages.dev/mcp",
      },
    ]);
  });
});
