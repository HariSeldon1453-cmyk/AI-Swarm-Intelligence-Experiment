import { detectProse } from "./validator";
import {
  cheapCostUsd,
  countTokens,
  estimateLatencyMs,
  frontierCostUsd,
} from "./tokenizer";
import type { GoldLabels, Metrics, SelfCheckReport, SieveDocument } from "./types";

function variants(val: string): string[] {
  const out = new Set<string>([val, val.replace(/,/g, "")]);
  if (val.endsWith("e9")) {
    const n = Number(val);
    if (Number.isFinite(n)) {
      const b = n / 1e9;
      out.add(String(b));
      out.add(b.toFixed(2));
      out.add(b.toFixed(1));
      out.add(`${b} billion`);
      out.add(`$${b} billion`);
    }
  }
  if (val.endsWith("pct")) {
    const p = val.slice(0, -3);
    out.add(p);
    out.add(`${p}%`);
  }
  if (/^\d+(?:\.\d+)?$/.test(val)) {
    const n = Number(val);
    if (n >= 1000) out.add(n.toLocaleString("en-US"));
    out.add(`$${n.toLocaleString("en-US")}`);
  }
  if (val === "none") {
    out.add("did not provide");
    out.add("will not issue");
    out.add("did not issue");
  }
  if (val === "v2_default") out.add("handshake v2");
  if (val === "unlimited") out.add("unlimited");
  return [...out];
}

function containsVal(hay: string, val: string): boolean {
  if (!val) return false;
  const flat = hay.replace(/,/g, "");
  return variants(val).some((v) => hay.includes(v) || flat.includes(v.replace(/,/g, "")));
}

function unlabeled(gold?: GoldLabels): gold is undefined {
  return gold === undefined;
}

function collapsedOutput(
  document: SieveDocument | null,
  selfCheck?: Pick<SelfCheckReport, "passed">,
): boolean {
  if (document === null) return true;
  if (document.records.length === 0) return true;
  if (selfCheck?.passed === false) return true;
  return false;
}

function signalOf(text: string, gold?: GoldLabels): number {
  if (unlabeled(gold)) return 0;
  if (gold.facts.length === 0) return 1;
  let hit = 0;
  for (const f of gold.facts) {
    if (containsVal(text, f.val) || containsVal(text, f.attr)) {
      // require value presence for a real hit
      if (containsVal(text, f.val)) hit++;
    }
  }
  return hit / gold.facts.length;
}

function contraRecall(doc: SieveDocument | null, gold?: GoldLabels, text?: string): number {
  if (unlabeled(gold)) return 0;
  if (gold.contradictions.length === 0) return 1;
  let hit = 0;
  for (const g of gold.contradictions) {
    if (doc) {
      const found = doc.records.some((r) => {
        if (r.type !== "contra" || r.attr !== g.attr) return false;
        const vals = [r.a.split(":")[1], r.b.split(":")[1]];
        return vals.includes(g.a) && vals.includes(g.b);
      });
      if (found) hit++;
    } else if (text && /\bcontradict/i.test(text) && containsVal(text, g.a) && containsVal(text, g.b)) {
      // Raw dumps and prose summaries may contain both values without marking the conflict.
      hit++;
    }
  }
  return hit / gold.contradictions.length;
}

export function computeMetrics(args: {
  raw: string;
  prose: string;
  ir: string;
  document: SieveDocument | null;
  gold?: GoldLabels;
  zeroProseScore: number;
  selfCheck?: Pick<SelfCheckReport, "passed">;
}): Metrics {
  const rawTokens = countTokens(args.raw);
  const proseTokens = countTokens(args.prose);
  const sieveTokens = countTokens(args.ir);
  const proseLeak = detectProse(args.ir);
  const proseLeakTokens = proseLeak.reduce((acc, p) => {
    const line = args.ir.split("\n")[p.line - 1] ?? "";
    return acc + countTokens(line);
  }, 0);

  const contradictionsCaught = args.document
    ? args.document.records.filter((r) => r.type === "contra").length
    : 0;
  const errorsPruned = args.document
    ? args.document.records.filter((r) => r.type === "prune").length
    : 0;

  const collapsed = collapsedOutput(args.document, args.selfCheck);
  const measured = !unlabeled(args.gold) && !collapsed;
  const signalRaw = signalOf(args.raw, args.gold);
  const signalProse = signalOf(args.prose, args.gold);
  const signalSieve = measured
    ? Math.max(
        signalOf(args.ir, args.gold),
        contraRecall(args.document, args.gold) * 0.15 + signalOf(args.ir, args.gold) * 0.85,
      )
    : 0;
  const signalRetention = measured ? Math.min(1, signalSieve) : 0;
  const contradictionRecall = collapsed ? 0 : contraRecall(args.document, args.gold);

  const frontierCostRawUsd = frontierCostUsd(rawTokens);
  const frontierCostSieveUsd = frontierCostUsd(sieveTokens);
  const cheap = cheapCostUsd(rawTokens, sieveTokens);
  const estimatedSavingsUsd = Math.max(0, frontierCostRawUsd - frontierCostSieveUsd - cheap);
  const estimatedSavingsPct =
    frontierCostRawUsd === 0 ? 0 : estimatedSavingsUsd / frontierCostRawUsd;

  const latencyRawMs = estimateLatencyMs(rawTokens, 180);
  const latencySieveMs = estimateLatencyMs(sieveTokens, 90) + estimateLatencyMs(rawTokens, 40);

  const compressionVsRaw = collapsed || sieveTokens === 0 ? 0 : rawTokens / sieveTokens;
  const compressionVsProse = collapsed || sieveTokens === 0 ? 0 : proseTokens / sieveTokens;
  const signalPerToken = collapsed || sieveTokens === 0 ? 0 : signalRetention / sieveTokens;

  return {
    rawTokens,
    proseTokens,
    sieveTokens,
    compressionVsRaw: Number(compressionVsRaw.toFixed(2)),
    compressionVsProse: Number(compressionVsProse.toFixed(2)),
    zeroProseScore: args.zeroProseScore,
    proseLeakTokens,
    contradictionsCaught,
    errorsPruned,
    signalRetention: Number(signalRetention.toFixed(3)),
    contradictionRecall: Number(contradictionRecall.toFixed(3)),
    signalPerToken: Number(signalPerToken.toFixed(6)),
    frontierCostRawUsd,
    frontierCostSieveUsd,
    cheapCostUsd: cheap,
    estimatedSavingsUsd,
    estimatedSavingsPct: Number(estimatedSavingsPct.toFixed(3)),
    latencyRawMs,
    latencySieveMs,
    pareto: [
      {
        id: "raw",
        label: "Raw context",
        tokens: rawTokens,
        signal: Number((0.55 * signalRaw + 0.45 * contraRecall(null, args.gold, args.raw)).toFixed(3)),
        contradictionRecall: Number(contraRecall(null, args.gold, args.raw).toFixed(3)),
        costUsd: frontierCostRawUsd,
        latencyMs: latencyRawMs,
      },
      {
        id: "prose",
        label: "Prose summary",
        tokens: proseTokens,
        signal: Number((0.55 * signalProse + 0.45 * contraRecall(null, args.gold, args.prose)).toFixed(3)),
        contradictionRecall: Number(contraRecall(null, args.gold, args.prose).toFixed(3)),
        costUsd: frontierCostUsd(proseTokens),
        latencyMs: estimateLatencyMs(proseTokens, 140),
      },
      {
        id: "sieve",
        label: "SieveIR",
        tokens: sieveTokens,
        signal: Number((0.55 * signalRetention + 0.45 * contradictionRecall).toFixed(3)),
        contradictionRecall: Number(contradictionRecall.toFixed(3)),
        costUsd: frontierCostSieveUsd + cheap,
        latencyMs: latencySieveMs,
      },
    ],
  };
}
