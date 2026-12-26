import { describe, expect, it } from "vitest";
import { runSieve } from "@/protocol/run";
import { validateSieve } from "@/protocol/validator";
import { SCENARIOS } from "@/scenarios";

describe("cheap-layer pipeline", () => {
  for (const scenario of SCENARIOS) {
    it(`compiles ${scenario.id} to valid zero-prose IR`, () => {
      const r = runSieve(scenario.input);
      const v = validateSieve(r.ir);
      expect(v.ok).toBe(true);
      expect(v.zeroProse).toBe(true);
      expect(r.ir.startsWith("H v=1")).toBe(true);
      expect(r.metrics.contradictionRecall).toBeGreaterThanOrEqual(0.99);
      expect(r.metrics.signalRetention).toBeGreaterThanOrEqual(0.99);
      expect(r.synthesis.answer.length).toBeGreaterThan(20);
    });
  }

  it("interns every source exactly once", () => {
    const r = runSieve(SCENARIOS[0].input);
    expect(r.document.interns).toHaveLength(SCENARIOS[0].input.sources.length);
    expect(r.document.interns[0].ref).toBe("$1");
  });
});
