import type { SieveDocument, Synthesis } from "./types";

function internLabel(doc: SieveDocument, ref: string): string {
  const e = doc.interns.find((x) => x.ref === ref);
  if (!e) return ref;
  return `${e.k} (${e.t}${e.d ? ", " + e.d : ""})`;
}

export function synthesizeFromIr(query: string, doc: SieveDocument): Synthesis {
  const facts = doc.records.filter((r) => r.type === "fact");
  const contras = doc.records.filter((r) => r.type === "contra");
  const pruned = doc.records.filter((r) => r.type === "prune");
  const bounds = doc.records.filter((r) => r.type === "bound");
  const gaps = doc.records.filter((r) => r.type === "gap");

  const bullets: string[] = [];
  const kept: string[] = [];
  const reconciled: string[] = [];
  const prunedLines: string[] = [];
  const gapLines: string[] = [];

  for (const f of facts) {
    if (f.type !== "fact") continue;
    const unit = f.u && !f.val.endsWith(f.u) && !f.val.endsWith("pct") ? ` ${f.u}` : "";
    const line = `${f.attr}=${f.val}${unit} from ${internLabel(doc, f.src)} (c=${f.c})`;
    bullets.push(line);
    kept.push(line);
  }

  for (const c of contras) {
    if (c.type !== "contra") continue;
    const line = `${c.attr}: ${c.a} vs ${c.b}; prefer ${c.pref} because ${c.why}${c.d ? "; delta " + c.d : ""}`;
    reconciled.push(line);
  }

  for (const p of pruned) {
    if (p.type !== "prune") continue;
    const claim = p.attr ? ` ${p.attr}${p.val ? "=" + p.val : ""}` : "";
    prunedLines.push(`${internLabel(doc, p.src)}${claim} pruned (${p.why})`);
  }

  for (const g of gaps) {
    if (g.type !== "gap") continue;
    gapLines.push(`${g.attr} unresolved (src=${g.src})`);
  }

  const boundText = bounds
    .filter((b) => b.type === "bound")
    .map((b) => (b.type === "bound" ? `${b.attr} in [${b.lo}, ${b.hi}] p=${b.p}` : ""))
    .filter(Boolean);

  const prefFacts = facts
    .filter((f) => f.type === "fact")
    .map((f) => (f.type === "fact" ? `${f.attr} ${f.val}` : ""))
    .join("; ");

  const answerParts = [
    `Query: ${query}`,
    prefFacts ? `Reconciled facts: ${prefFacts}.` : "No surviving facts.",
    reconciled.length ? `Contradictions resolved: ${reconciled.length}.` : "No contradictions.",
    prunedLines.length ? `Pruned ${prunedLines.length} stale, duplicate, or low-trust claims.` : "",
    gapLines.length ? `Open gaps: ${gapLines.join("; ")}.` : "",
    boundText.length ? `Bounds: ${boundText.join("; ")}.` : "",
  ].filter(Boolean);

  const confidence =
    facts.length === 0
      ? 0.2
      : Math.min(
          0.97,
          facts.reduce((a, f) => a + (f.type === "fact" ? f.c : 0), 0) / facts.length,
        );

  return {
    answer: answerParts.join(" "),
    bullets,
    diff: {
      kept,
      reconciled,
      pruned: prunedLines,
      gaps: gapLines,
    },
    confidence: Number(confidence.toFixed(2)),
  };
}
