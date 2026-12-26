import { describe, expect, it } from "vitest";
import { detectContradictions } from "@/protocol/contradict";
import { extractClaims } from "@/protocol/extract";
import { pruneClaims } from "@/protocol/prune";
import { earningsScenario } from "@/scenarios/earnings";
import { ragScenario } from "@/scenarios/rag";
import { sdkScenario } from "@/scenarios/sdk";

describe("pruneClaims", () => {
  it("prunes the stale 2025 earnings blog", () => {
    const claims = extractClaims(earningsScenario.sources);
    const contras = detectContradictions(claims, earningsScenario.sources);
    const { pruned } = pruneClaims(claims, earningsScenario.sources, contras, earningsScenario.asOf!);
    expect(pruned.some((p) => p.why === "stale" && p.claim.val === "3.8e9")).toBe(true);
  });

  it("prunes the viral $5B outlier", () => {
    const claims = extractClaims(earningsScenario.sources);
    const contras = detectContradictions(claims, earningsScenario.sources);
    const { pruned } = pruneClaims(claims, earningsScenario.sources, contras, earningsScenario.asOf!);
    expect(pruned.some((p) => p.claim.val === "5e9" && (p.why === "outlier" || p.why === "low_trust"))).toBe(true);
  });

  it("prunes the 2023 ACH handbook as stale", () => {
    const claims = extractClaims(ragScenario.sources);
    const contras = detectContradictions(claims, ragScenario.sources);
    const { pruned } = pruneClaims(claims, ragScenario.sources, contras, ragScenario.asOf!);
    expect(pruned.some((p) => p.claim.val === "10000" && p.why === "stale")).toBe(true);
  });

  it("prunes the 2024 legacyHandshake forum advice", () => {
    const claims = extractClaims(sdkScenario.sources);
    const contras = detectContradictions(claims, sdkScenario.sources);
    const { pruned } = pruneClaims(claims, sdkScenario.sources, contras, sdkScenario.asOf!);
    expect(pruned.some((p) => p.claim.val === "legacy_true")).toBe(true);
  });
});
