import { runDeterministicSelfCheck } from "./loop";
import { computeMetrics } from "./metrics";
import { compileSieve, proseSummary, rawContext } from "./pipeline";
import { synthesizeFromIr } from "./synthesize";
import { validateSieve } from "./validator";
import type { QueryInput, SieveResult } from "./types";

export function runSieve(input: QueryInput): SieveResult {
  const compiled = compileSieve(input);
  const checked = runDeterministicSelfCheck(compiled.ir, { repair: true });
  const ir = checked.ir;
  const validation = validateSieve(ir);
  const raw = rawContext(input);
  const prose = proseSummary(input, compiled.claims);
  const document = validation.document ?? compiled.document;
  const metrics = computeMetrics({
    raw,
    prose,
    ir,
    document,
    gold: input.gold,
    zeroProseScore: validation.zeroProseScore,
    selfCheck: checked.report,
  });
  const synthesis = synthesizeFromIr(input.query, document);
  const asOf =
    input.asOf ||
    input.sources.map((s) => s.date).sort().at(-1) ||
    "2026-12-25";

  return {
    query: input.query,
    asOf,
    rawContext: raw,
    proseSummary: prose,
    ir,
    document,
    validation,
    metrics,
    synthesis,
    stats: compiled.stats,
    claims: compiled.claims,
    mode: "demo",
    selfCheck: checked.report,
  };
}
