import { describe, expect, it } from "vitest";
import {
  clientIp,
  MAX_REQUEST_BYTES,
  readJsonBody,
  sanitizeSources,
} from "../src/app/api/sieve/request";

const validSource = {
  kind: "docs",
  title: "Reference",
  url: "https://docs.example.test/policy",
  date: "2026-10-31",
  text: "Source text",
};

describe("API request validation", () => {
  it("rejects a body over the limit even when Content-Length is absent", async () => {
    const request = new Request("https://example.test/api/sieve", {
      method: "POST",
      body: JSON.stringify({ payload: "x".repeat(MAX_REQUEST_BYTES) }),
    });

    await expect(readJsonBody(request)).resolves.toEqual({ error: "payload_too_large" });
  });

  it("accepts bounded JSON and rejects malformed JSON", async () => {
    const valid = new Request("https://example.test/api/sieve", {
      method: "POST",
      body: JSON.stringify({ query: "test" }),
    });
    const malformed = new Request("https://example.test/api/sieve", {
      method: "POST",
      body: "{",
    });

    await expect(readJsonBody(valid)).resolves.toEqual({ body: { query: "test" } });
    await expect(readJsonBody(malformed)).resolves.toEqual({ error: "invalid_json" });
  });

  it("validates source kind, URL scheme, and calendar date", () => {
    expect(sanitizeSources([validSource])).toHaveLength(1);
    expect(sanitizeSources([{ ...validSource, kind: "unknown" }])).toBeNull();
    expect(sanitizeSources([{ ...validSource, url: "file:///etc/passwd" }])).toBeNull();
    expect(sanitizeSources([{ ...validSource, date: "2026-02-30" }])).toBeNull();
  });

  it("does not trust forwarded IPs unless the proxy hop count is configured", () => {
    const request = new Request("https://example.test/api/sieve", {
      headers: { "x-forwarded-for": "198.51.100.23, 203.0.113.9" },
    });

    expect(clientIp(request, undefined)).toBe("shared-untrusted-proxy");
    expect(clientIp(request, "0")).toBe("203.0.113.9");
    expect(clientIp(request, "1")).toBe("198.51.100.23");
    expect(clientIp(request, "2")).toBe("shared-untrusted-proxy");
  });
});
