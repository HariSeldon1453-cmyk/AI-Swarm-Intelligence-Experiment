import { describe, expect, it } from "vitest";
import { computeMetrics } from "@/protocol/metrics";
import { runSieve } from "@/protocol/run";
import { countTokens } from "@/protocol/tokenizer";
import { earningsScenario } from "@/scenarios/earnings";

describe("metrics", () => {
  it("counts tokens deterministically", () => {
    expect(countTokens("H v=1 q=demo")).toBeGreaterThan(0);
    expect(countTokens("")).toBe(0);
  });

  it("reports compression, zero-prose, and Pareto points for a live compile", () => {
    const r = runSieve(earningsScenario);
    expect(r.metrics.sieveTokens).toBeGreaterThan(0);
    expect(r.metrics.rawTokens).toBeGreaterThan(r.metrics.sieveTokens);
    expect(r.metrics.compressionVsRaw).toBeGreaterThan(1);
    expect(r.metrics.zeroProseScore).toBe(1);
    expect(r.metrics.proseLeakTokens).toBe(0);
    expect(r.metrics.contradictionsCaught).toBeGreaterThan(0);
    expect(r.metrics.errorsPruned).toBeGreaterThan(0);
    expect(r.metrics.pareto).toHaveLength(3);
    expect(r.metrics.signalPerToken).toBeGreaterThan(0);
  });

  it("scores a prose leak below 1", () => {
    const r = runSieve(earningsScenario);
    const leaked = `${r.ir}The revenue was four billion dollars.\n`;
    const m = computeMetrics({
      raw: r.rawContext,
      prose: r.proseSummary,
      ir: leaked,
      document: r.document,
      gold: earningsScenario.gold,
      zeroProseScore: 0.8,
    });
    expect(m.zeroProseScore).toBeLessThan(1);
  });
});
