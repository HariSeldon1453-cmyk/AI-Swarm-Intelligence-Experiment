import { detectContradictions } from "./contradict";
import { claimsByAttr, extractClaims, queryAttrs } from "./extract";
import { hostPath, slugify, sourceRank, trimNum } from "./normalize";
import { pruneClaims, survivingFacts } from "./prune";
import { serializeDocument } from "./serialize";
import type {
  BoundRecord,
  Claim,
  ContraRecord,
  EdgeRecord,
  FactRecord,
  GapRecord,
  InternEntry,
  PipelineStats,
  PruneRecord,
  QueryInput,
  SieveDocument,
  SieveRecord,
  SourceInput,
} from "./types";
import { SIEVE_VERSION } from "./types";

function refOf(sourceIndex: number): string {
  return `$${sourceIndex + 1}`;
}

function internSources(sources: SourceInput[]): InternEntry[] {
  return sources.map((s, i) => {
    const { host } = hostPath(s.url);
    return {
      ref: `$${i + 1}`,
      n: i + 1,
      k: slugify(s.id || s.title, 24),
      t: s.kind,
      d: s.date,
      host,
    };
  });
}

function confStr(n: number): string {
  return trimNum(Math.round(n * 100) / 100);
}

function factFromClaim(c: Claim): FactRecord {
  return {
    type: "fact",
    src: refOf(c.sourceIndex),
    attr: c.attr,
    val: c.val,
    c: Math.round(c.confidence * 100) / 100,
    u: c.unit,
    q: c.period && c.attr === "temp_c" ? c.period : undefined,
    extra: {},
    line: 0,
    raw: "",
  };
}

function boundsFromKept(kept: Claim[]): BoundRecord[] {
  const byAttr = claimsByAttr(kept);
  const out: BoundRecord[] = [];
  for (const [attr, list] of byAttr) {
    const nums = list.filter((c) => c.numeric !== undefined);
    if (nums.length === 0) continue;
    const values = nums.map((c) => c.numeric!) ;
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const unit = nums[0]?.unit;
    const spread = hi === lo ? 0 : (hi - lo) / Math.max(Math.abs(hi), Math.abs(lo), 1e-9);
    if (spread === 0) continue;
    const p = spread < 0.01 ? 0.95 : spread < 0.05 ? 0.9 : 0.75;
    out.push({
      type: "bound",
      attr,
      lo: nums.find((c) => c.numeric === lo)?.val ?? String(lo),
      hi: nums.find((c) => c.numeric === hi)?.val ?? String(hi),
      p,
      u: unit,
      extra: {},
      line: 0,
      raw: "",
    });
  }
  return out;
}

function compactPrunes(
  pruned: ReturnType<typeof pruneClaims>["pruned"],
  facts: Claim[],
): PruneRecord[] {
  const live = new Set(facts.map((f) => f.sourceIndex));
  const bySrc = new Map<number, typeof pruned>();
  for (const p of pruned) {
    const list = bySrc.get(p.claim.sourceIndex) ?? [];
    list.push(p);
    bySrc.set(p.claim.sourceIndex, list);
  }
  const out: PruneRecord[] = [];
  for (const [srcIdx, list] of bySrc) {
    const onlyDup = list.every((p) => p.why === "dup" || p.why === "near_dup");
    if (onlyDup && !live.has(srcIdx)) {
      const near = list.find((p) => p.why === "near_dup") ?? list[0];
      out.push({
        type: "prune",
        src: refOf(srcIdx),
        why: near.why,
        extra: near.extra.of ? { of: near.extra.of } : {},
        line: 0,
        raw: "",
      });
      continue;
    }
    for (const p of list) {
      if ((p.why === "dup" || p.why === "near_dup") && live.has(srcIdx)) continue;
      out.push({
        type: "prune",
        src: refOf(p.claim.sourceIndex),
        attr: p.claim.attr,
        val: p.claim.val,
        why: p.why,
        extra: p.extra,
        line: 0,
        raw: "",
      });
    }
  }
  return out;
}

function compactContras(
  contras: ReturnType<typeof detectContradictions>,
  sources: SourceInput[],
): ContraRecord[] {
  const best = new Map<string, (typeof contras)[number]>();
  for (const c of contras) {
    const losing = c.pref === c.a ? c.b : c.a;
    const key = `${c.attr}|${losing.val}`;
    const prev = best.get(key);
    if (!prev) {
      best.set(key, c);
      continue;
    }
    const prevLose = prev.pref === prev.a ? prev.b : prev.a;
    const rankNew = sourceRank(sources[c.pref.sourceIndex]?.kind ?? "other");
    const rankOld = sourceRank(sources[prev.pref.sourceIndex]?.kind ?? "other");
    if (rankNew > rankOld) best.set(key, c);
    else if (rankNew === rankOld && losing.confidence > prevLose.confidence) best.set(key, c);
  }

  return [...best.values()].map((c) => {
    const losing = c.pref === c.a ? c.b : c.a;
    return {
      type: "contra" as const,
      attr: c.attr,
      a: `${refOf(c.pref.sourceIndex)}:${c.pref.val}`,
      b: `${refOf(losing.sourceIndex)}:${losing.val}`,
      d: c.delta,
      pref: refOf(c.pref.sourceIndex),
      why: c.why.replace(/>/g, "_gt_").replace(/[^A-Za-z0-9_.:/+%-]/g, "_"),
      c: Math.round(c.confidence * 100) / 100,
      extra: {},
      line: 0,
      raw: "",
    };
  });
}

function supportEdges(
  facts: Claim[],
  pruned: ReturnType<typeof pruneClaims>["pruned"],
  sources: SourceInput[],
): EdgeRecord[] {
  const edges: EdgeRecord[] = [];
  const seen = new Set<string>();
  const add = (e: EdgeRecord) => {
    const k = `${e.from}|${e.rel}|${e.to}|${e.attr ?? ""}`;
    if (seen.has(k)) return;
    seen.add(k);
    edges.push(e);
  };

  for (const p of pruned) {
    if ((p.why === "dup" || p.why === "near_dup") && p.extra.of) {
      add({
        type: "edge",
        from: refOf(p.claim.sourceIndex),
        rel: "supports",
        to: p.extra.of,
        extra: {},
        line: 0,
        raw: "",
      });
    }
  }

  const byAttr = claimsByAttr(facts);
  for (const [attr, list] of byAttr) {
    if (list.length < 2) continue;
    const ranked = [...list].sort(
      (a, b) =>
        sourceRank(sources[b.sourceIndex]?.kind ?? "other") -
        sourceRank(sources[a.sourceIndex]?.kind ?? "other"),
    );
    for (let i = 1; i < ranked.length; i++) {
      if (ranked[i].val === ranked[0].val) {
        add({
          type: "edge",
          from: refOf(ranked[i].sourceIndex),
          rel: "supports",
          to: refOf(ranked[0].sourceIndex),
          attr,
          extra: {},
          line: 0,
          raw: "",
        });
      }
    }
  }
  return edges;
}

function gapsFrom(query: string, facts: Claim[], sources: SourceInput[]): GapRecord[] {
  const wanted = queryAttrs(query);
  const have = new Set(facts.map((f) => f.attr));
  const gaps: GapRecord[] = [];
  for (const attr of wanted) {
    if (!have.has(attr)) {
      gaps.push({
        type: "gap",
        attr,
        src: "none",
        extra: {},
        line: 0,
        raw: "",
      });
    }
  }
  // explicit none values count as answered, not gaps
  void sources;
  return gaps;
}

export function compileSieve(input: QueryInput): {
  document: SieveDocument;
  ir: string;
  claims: Claim[];
  stats: PipelineStats;
} {
  const asOf =
    input.asOf ||
    input.sources.map((s) => s.date).sort().at(-1) ||
    "2026-12-25";
  const claims = extractClaims(input.sources);
  const contras = detectContradictions(claims, input.sources);
  const { kept, pruned } = pruneClaims(claims, input.sources, contras, asOf);
  const facts = survivingFacts(kept, input.sources);

  const intern = internSources(input.sources);
  const records: SieveRecord[] = [];

  for (const f of facts) records.push(factFromClaim(f));

  const contraRecs: ContraRecord[] = compactContras(contras, input.sources);
  records.push(...contraRecs);

  const pruneRecs: PruneRecord[] = compactPrunes(pruned, facts);
  records.push(...pruneRecs);

  records.push(...boundsFromKept(facts));
  records.push(...supportEdges(kept, pruned, input.sources));
  records.push(...gapsFrom(input.query, facts, input.sources));

  const document: SieveDocument = {
    header: {
      v: SIEVE_VERSION,
      q: input.qid ? slugify(input.qid, 40) : slugify(input.query, 40),
      nsrc: intern.length,
      nrec: records.length,
      extra: { asof: asOf },
      line: 1,
      raw: "",
    },
    interns: intern,
    records,
    text: "",
  };
  const ir = serializeDocument(document);
  document.text = ir;

  return {
    document,
    ir,
    claims,
    stats: {
      claimsExtracted: claims.length,
      contradictions: contraRecs.length,
      pruned: pruneRecs.length,
      factsKept: facts.length,
      gaps: records.filter((r) => r.type === "gap").length,
    },
  };
}

export function rawContext(input: QueryInput): string {
  const blocks = input.sources.map((s, i) => {
    return [
      `BEGIN CHUNK ${i + 1}`,
      `title: ${s.title}`,
      `url: ${s.url}`,
      `date: ${s.date}`,
      `kind: ${s.kind}`,
      `passage: ${s.text}`,
      `note: this chunk is passed through verbatim and may overlap or conflict with other retrieved passages.`,
      `END CHUNK ${i + 1}`,
    ].join("\n");
  });
  return `QUERY: ${input.query}\nASOF: ${input.asOf ?? ""}\nRETRIEVAL: unreconciled multi-source dump for the frontier model.\n\n${blocks.join("\n\n")}`;
}

export function proseSummary(input: QueryInput, claims: Claim[]): string {
  const lines: string[] = [
    `The user asked the following question: ${input.query}`,
    `What follows is a prose summary of the retrieved sources, written so a frontier model can read them in ordinary language.`,
  ];
  for (const s of input.sources) {
    const snippet = s.text.replace(/\s+/g, " ");
    lines.push(
      `According to ${s.title}, a ${s.kind} source dated ${s.date} and retrieved from ${s.url}, the passage says the following in ordinary language: ${snippet}`,
    );
  }
  if (claims.length) {
    lines.push("The figures above are restated in ordinary language and still have to be reconciled by the reader.");
  }
  return lines.join("\n");
}

export { confStr };
