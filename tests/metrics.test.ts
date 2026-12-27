import { describe, expect, it } from "vitest";
import { computeMetrics } from "@/protocol/metrics";
import { runSieve } from "@/protocol/run";
import { countTokens } from "@/protocol/tokenizer";
import type { SieveDocument } from "@/protocol/types";
import { SCENARIOS } from "@/scenarios";
import { earningsScenario } from "@/scenarios/earnings";

function emptyDocument(base: SieveDocument): SieveDocument {
  return {
    ...base,
    header: { ...base.header, nrec: 0 },
    records: [],
  };
}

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

  it("does not fabricate retention, recall, or compression for a null document", () => {
    const r = runSieve(earningsScenario);
    const m = computeMetrics({
      raw: r.rawContext,
      prose: r.proseSummary,
      ir: r.ir,
      document: null,
      gold: earningsScenario.gold,
      zeroProseScore: 0,
    });
    expect(m.signalRetention).toBe(0);
    expect(m.contradictionRecall).toBe(0);
    expect(m.compressionVsRaw).toBe(0);
    expect(m.signalPerToken).toBe(0);
  });

  it("does not fabricate retention, recall, or compression for empty records", () => {
    const r = runSieve(earningsScenario);
    const m = computeMetrics({
      raw: r.rawContext,
      prose: r.proseSummary,
      ir: "H v=1 q=empty nsrc=0 nrec=0 asof=2026-12-01\n",
      document: emptyDocument(r.document),
      gold: earningsScenario.gold,
      zeroProseScore: 1,
    });
    expect(m.signalRetention).toBe(0);
    expect(m.contradictionRecall).toBe(0);
    expect(m.compressionVsRaw).toBe(0);
    expect(m.signalPerToken).toBe(0);
  });

  it("does not let a failed self-check win on retention, recall, or compression", () => {
    const r = runSieve(earningsScenario);
    const m = computeMetrics({
      raw: r.rawContext,
      prose: r.proseSummary,
      ir: r.ir,
      document: r.document,
      gold: earningsScenario.gold,
      zeroProseScore: r.metrics.zeroProseScore,
      selfCheck: { passed: false },
    });
    expect(m.signalRetention).toBe(0);
    expect(m.contradictionRecall).toBe(0);
    expect(m.compressionVsRaw).toBe(0);
    expect(m.signalPerToken).toBe(0);
  });

  it("does not fabricate 1.0 retention or recall on unlabeled runs", () => {
    const r = runSieve(earningsScenario);
    const m = computeMetrics({
      raw: r.rawContext,
      prose: r.proseSummary,
      ir: r.ir,
      document: r.document,
      gold: undefined,
      zeroProseScore: r.metrics.zeroProseScore,
      selfCheck: { passed: true },
    });
    expect(m.signalRetention).toBe(0);
    expect(m.contradictionRecall).toBe(0);
    expect(m.signalPerToken).toBe(0);
    expect(m.compressionVsRaw).toBeGreaterThan(1);
    for (const point of m.pareto) {
      expect(point.signal).toBe(0);
      expect(point.contradictionRecall).toBe(0);
    }
  });

  it("keeps labeled demo fixtures at full retention and recall", () => {
    for (const scenario of SCENARIOS) {
      const r = runSieve(scenario.input);
      expect(r.selfCheck.passed).toBe(true);
      expect(r.document.records.length).toBeGreaterThan(0);
      expect(r.metrics.signalRetention).toBeGreaterThanOrEqual(0.99);
      expect(r.metrics.contradictionRecall).toBeGreaterThanOrEqual(0.99);
      expect(r.metrics.compressionVsRaw).toBeGreaterThan(1);
      expect(r.metrics.signalPerToken).toBeGreaterThan(0);
    }
  });
});
