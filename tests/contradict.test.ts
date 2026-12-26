import { describe, expect, it } from "vitest";
import { detectContradictions } from "@/protocol/contradict";
import { extractClaims } from "@/protocol/extract";
import { earningsScenario } from "@/scenarios/earnings";
import { ragScenario } from "@/scenarios/rag";
import type { Claim, SourceInput } from "@/protocol/types";

describe("detectContradictions", () => {
  it("catches numeric revenue conflicts in the earnings fixture", () => {
    const claims = extractClaims(earningsScenario.sources);
    const contras = detectContradictions(claims, earningsScenario.sources);
    const rev = contras.filter((c) => c.attr === "rev");
    expect(rev.length).toBeGreaterThan(0);
    expect(rev.some((c) => c.a.val === "4.21e9" || c.b.val === "4.21e9")).toBe(true);
    expect(rev.some((c) => c.pref.val === "4.21e9")).toBe(true);
  });

  it("prefers the filing over a hallucinated RAG cap", () => {
    const claims = extractClaims(ragScenario.sources);
    const contras = detectContradictions(claims, ragScenario.sources);
    const hit = contras.find((c) => c.attr === "ach_limit" && (c.a.val === "100000" || c.b.val === "100000"));
    expect(hit).toBeTruthy();
    expect(hit?.pref.val).toBe("25000");
  });

  it("does not flag identical values as contradictions", () => {
    const sources: SourceInput[] = [
      { kind: "filing", title: "a", url: "https://a.example", date: "2026-01-01", text: "" },
      { kind: "news", title: "b", url: "https://b.example", date: "2026-01-02", text: "" },
    ];
    const claims: Claim[] = [
      { sourceIndex: 0, attr: "eps", val: "1.84", raw: "1.84", numeric: 1.84, confidence: 0.9 },
      { sourceIndex: 1, attr: "eps", val: "1.84", raw: "1.84", numeric: 1.84, confidence: 0.8 },
    ];
    expect(detectContradictions(claims, sources)).toHaveLength(0);
  });
});
