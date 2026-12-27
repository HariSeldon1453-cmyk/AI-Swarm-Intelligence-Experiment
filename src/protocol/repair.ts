import { REF_RE } from "./grammar";
import { parseSieve } from "./parser";
import { serializeDocument } from "./serialize";
import type {
  ContraRecord,
  InternEntry,
  SieveDocument,
  SieveRecord,
} from "./types";

const SIEVE_LINE = /^(?:H\s|\$[1-9][0-9]*(?:\s|$)|[!^?\/>\-]\s)/;

function stripFences(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((line) => !/^\s*```/.test(line))
    .join("\n");
}

function keepSieveLines(text: string): string {
  const kept: string[] = [];
  for (const line of stripFences(text).split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (SIEVE_LINE.test(trimmed)) kept.push(trimmed);
  }
  return kept.join("\n") + (kept.length ? "\n" : "");
}

function rewriteRef(value: string, remap: Map<string, string>): string | null {
  if (REF_RE.test(value)) return remap.get(value) ?? null;
  const side = value.match(/^(\$[1-9][0-9]*):(.*)$/);
  if (side) {
    const next = remap.get(side[1]);
    return next ? `${next}:${side[2]}` : null;
  }
  return value;
}

function rewriteRecord(rec: SieveRecord, remap: Map<string, string>): SieveRecord | null {
  const extra: Record<string, string> = {};
  for (const [k, v] of Object.entries(rec.extra)) {
    const next = rewriteRef(v, remap);
    if (next === null) return null;
    extra[k] = next;
  }

  if (rec.type === "fact") {
    const src = rewriteRef(rec.src, remap);
    if (!src) return null;
    const { attr: _a, val: _v, c: _c, u: _u, q: _q, ...rest } = extra;
    void _a;
    void _v;
    void _c;
    void _u;
    void _q;
    return { ...rec, src, extra: rest };
  }
  if (rec.type === "prune") {
    const src = rewriteRef(rec.src, remap);
    if (!src) return null;
    const { attr: _a, val: _v, why: _w, ...rest } = extra;
    void _a;
    void _v;
    void _w;
    return { ...rec, src, extra: rest };
  }
  if (rec.type === "edge") {
    const from = rewriteRef(rec.from, remap);
    const to = rewriteRef(rec.to, remap);
    if (!from || !to) return null;
    return { ...rec, from, to, extra };
  }
  if (rec.type === "contra") {
    const pref = rewriteRef(rec.pref, remap);
    const a = rewriteRef(rec.a, remap);
    const b = rewriteRef(rec.b, remap);
    if (!pref || !a || !b) return null;
    return { ...rec, pref, a, b, extra };
  }
  if (rec.type === "gap") {
    if (rec.src === "none") return { ...rec, extra };
    const src = rewriteRef(rec.src, remap);
    if (!src) return null;
    return { ...rec, src, extra };
  }
  return { ...rec, extra };
}

function pruneCoversFact(
  prune: Extract<SieveRecord, { type: "prune" }>,
  fact: Extract<SieveRecord, { type: "fact" }>,
): boolean {
  if (prune.src !== fact.src) return false;
  if (prune.attr && prune.attr !== fact.attr) return false;
  if (prune.val && prune.val !== fact.val) return false;
  return true;
}

function repairContra(rec: ContraRecord, defined: Set<string>): ContraRecord | null {
  const aRef = rec.a.split(":")[0];
  const bRef = rec.b.split(":")[0];
  const aVal = rec.a.slice(aRef.length + 1);
  const bVal = rec.b.slice(bRef.length + 1);
  if (!defined.has(aRef) || !defined.has(bRef)) return null;
  if (aRef === bRef || aVal === bVal) return null;
  let pref = rec.pref;
  if (pref !== aRef && pref !== bRef) pref = aRef;
  if (!defined.has(pref)) return null;
  return { ...rec, pref };
}

function densifyInterns(interns: InternEntry[]): {
  interns: InternEntry[];
  remap: Map<string, string>;
} {
  const unique: InternEntry[] = [];
  const seen = new Set<number>();
  for (const intern of [...interns].sort((a, b) => a.n - b.n)) {
    if (seen.has(intern.n)) continue;
    seen.add(intern.n);
    unique.push(intern);
  }
  const remap = new Map<string, string>();
  const densified = unique.map((intern, i) => {
    const n = i + 1;
    const ref = `$${n}`;
    remap.set(intern.ref, ref);
    return { ...intern, n, ref };
  });
  return { interns: densified, remap };
}

function internLineCount(text: string): number {
  let n = 0;
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    const sig = trimmed.split(/\s+/)[0] ?? "";
    if (REF_RE.test(sig) && trimmed.includes("=")) n += 1;
  }
  return n;
}

export function repairSieve(text: string): { ir: string; document: SieveDocument | null } {
  const cleaned = keepSieveLines(text);
  const parsed = parseSieve(cleaned);
  if (!parsed.document) {
    return { ir: cleaned, document: null };
  }
  // Keep intern rows the parser could not bind; rewriting would erase them and
  // collapse referencing records into an empty nsrc=0 nrec=0 wire.
  if (internLineCount(cleaned) > parsed.document.interns.length) {
    return { ir: cleaned, document: parsed.document };
  }

  const { interns, remap } = densifyInterns(parsed.document.interns);
  const defined = new Set(interns.map((x) => x.ref));
  const rewritten: SieveRecord[] = [];
  for (const rec of parsed.document.records) {
    const next = rewriteRecord(rec, remap);
    if (next) rewritten.push(next);
  }

  const facts = rewritten.filter((r): r is Extract<SieveRecord, { type: "fact" }> => r.type === "fact");
  const records: SieveRecord[] = [];
  for (const rec of rewritten) {
    if (rec.type === "prune" && facts.some((f) => pruneCoversFact(rec, f))) {
      continue;
    }
    if (rec.type === "contra") {
      const fixed = repairContra(rec, defined);
      if (fixed) records.push(fixed);
      continue;
    }
    if (rec.type === "edge" && (!defined.has(rec.from) || !defined.has(rec.to))) {
      continue;
    }
    records.push(rec);
  }

  const sourceCount = interns.filter((x) => x.t !== "entity" && x.t !== "query").length;
  const document: SieveDocument = {
    header: {
      ...parsed.document.header,
      nsrc: sourceCount,
      nrec: records.length,
    },
    interns,
    records,
    text: "",
  };
  const ir = serializeDocument(document);
  document.text = ir;
  return { ir, document };
}
