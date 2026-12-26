import { nearlyEqual, numericDelta, sourceRank } from "./normalize";
import type { Claim, SourceInput } from "./types";

export interface DetectedContra {
  attr: string;
  a: Claim;
  b: Claim;
  pref: Claim;
  why: string;
  delta?: string;
  confidence: number;
}

function claimKey(c: Claim): string {
  return `${c.sourceIndex}:${c.attr}:${c.val}`;
}

function valuesConflict(a: Claim, b: Claim, sources: SourceInput[]): boolean {
  if (a.val === b.val) return false;
  if (a.attr === "handshake") {
    const ok = new Set(["v2_default", "env_removed", "env:v2"]);
    if (ok.has(a.val) && ok.has(b.val)) return false;
  }
  if (a.attr === "temp_c" && a.period && b.period && a.period !== b.period) {
    const ka = sources[a.sourceIndex];
    const kb = sources[b.sourceIndex];
    const noisy = (s?: SourceInput) =>
      !s ||
      s.kind === "handbook" ||
      s.kind === "blog" ||
      s.kind === "social" ||
      /tabloid/i.test(s.title) ||
      Boolean(s.id && s.id.includes("headline"));
    if (!noisy(ka) && !noisy(kb)) return false;
  }
  if (a.numeric !== undefined && b.numeric !== undefined) {
    const rel = a.attr === "temp_c" || a.attr === "eps" || a.attr === "gm" ? 0.02 : 0.005;
    return !nearlyEqual(a.numeric, b.numeric, rel);
  }
  if (a.val === "unlimited" || b.val === "unlimited") return true;
  if (a.val === "none" || b.val === "none") return a.val !== b.val;
  return a.val !== b.val;
}

function noisePenalty(s?: SourceInput): number {
  if (!s) return 40;
  if (s.kind === "social" || s.kind === "blog") return 35;
  if (s.kind === "handbook" || s.kind === "forum") return 20;
  if (/tabloid/i.test(s.title) || (s.id && s.id.includes("headline"))) return 45;
  if (s.kind === "rag" && /no document id|conflicts with/i.test(s.text)) return 30;
  return 0;
}

function prefer(a: Claim, b: Claim, sources: SourceInput[]): Claim {
  const sa = sources[a.sourceIndex];
  const sb = sources[b.sourceIndex];
  const ra = sourceRank(sa?.kind ?? "other") + a.confidence * 10 - noisePenalty(sa);
  const rb = sourceRank(sb?.kind ?? "other") + b.confidence * 10 - noisePenalty(sb);
  if (ra !== rb) return ra > rb ? a : b;
  const da = Date.parse(sa?.date ?? "") || 0;
  const db = Date.parse(sb?.date ?? "") || 0;
  if (da !== db) return da > db ? a : b;
  return a.confidence >= b.confidence ? a : b;
}

function whyPref(pref: Claim, other: Claim, sources: SourceInput[]): string {
  const kp = sources[pref.sourceIndex]?.kind ?? "other";
  const ko = sources[other.sourceIndex]?.kind ?? "other";
  if (kp !== ko) return `${kp}>${ko}`;
  return "rank";
}

export function detectContradictions(claims: Claim[], sources: SourceInput[]): DetectedContra[] {
  const byAttr = new Map<string, Claim[]>();
  for (const c of claims) {
    const list = byAttr.get(c.attr) ?? [];
    list.push(c);
    byAttr.set(c.attr, list);
  }

  const out: DetectedContra[] = [];
  const seen = new Set<string>();

  for (const [attr, list] of byAttr) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (a.sourceIndex === b.sourceIndex) continue;
        if (!valuesConflict(a, b, sources)) continue;
        const pref = prefer(a, b, sources);
        const other = pref === a ? b : a;
        const key = `${attr}|${claimKey(pref)}|${claimKey(other)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        let delta: string | undefined;
        if (pref.numeric !== undefined && other.numeric !== undefined) {
          delta = numericDelta(pref.numeric, other.numeric);
        }
        const rankGap =
          sourceRank(sources[pref.sourceIndex]?.kind ?? "other") -
          sourceRank(sources[other.sourceIndex]?.kind ?? "other");
        const confidence = Math.min(0.99, 0.7 + Math.max(0, rankGap) / 200);
        out.push({
          attr,
          a: pref,
          b: other,
          pref,
          why: whyPref(pref, other, sources),
          delta,
          confidence,
        });
      }
    }
  }
  return out;
}

export function contradictionPairs(contras: DetectedContra[]): Array<{ attr: string; a: string; b: string }> {
  return contras.map((c) => ({ attr: c.attr, a: c.a.val, b: c.b.val }));
}
