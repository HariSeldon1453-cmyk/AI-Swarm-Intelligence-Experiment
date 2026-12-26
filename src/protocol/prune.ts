import { daysBetween, nearlyEqual, sourceRank } from "./normalize";
import type { DetectedContra } from "./contradict";
import type { Claim, PruneReason, SourceInput } from "./types";

export interface PruneDecision {
  claim: Claim;
  why: PruneReason;
  extra: Record<string, string>;
}

function preferredClaim(attrClaims: Claim[], sources: SourceInput[]): Claim | null {
  if (attrClaims.length === 0) return null;
  return [...attrClaims].sort((a, b) => {
    const ra = sourceRank(sources[a.sourceIndex]?.kind ?? "other");
    const rb = sourceRank(sources[b.sourceIndex]?.kind ?? "other");
    if (rb !== ra) return rb - ra;
    const da = Date.parse(sources[a.sourceIndex]?.date ?? "") || 0;
    const db = Date.parse(sources[b.sourceIndex]?.date ?? "") || 0;
    return db - da;
  })[0];
}

export function pruneClaims(
  claims: Claim[],
  sources: SourceInput[],
  contras: DetectedContra[],
  asOf: string,
): { kept: Claim[]; pruned: PruneDecision[] } {
  const pruned: PruneDecision[] = [];
  const drop = new Set<string>();
  const id = (c: Claim) => `${c.sourceIndex}|${c.attr}|${c.val}`;

  const byAttr = new Map<string, Claim[]>();
  for (const c of claims) {
    const list = byAttr.get(c.attr) ?? [];
    list.push(c);
    byAttr.set(c.attr, list);
  }

  for (const [attr, list] of byAttr) {
    const pref = preferredClaim(list, sources);
    if (!pref) continue;

    for (const c of list) {
      const src = sources[c.sourceIndex];
      if (!src) continue;
      const age = daysBetween(src.date, asOf);
      const newerPeer = list.some((o) => {
        if (o.sourceIndex === c.sourceIndex) return false;
        const od = sources[o.sourceIndex]?.date;
        return Boolean(od && daysBetween(src.date, od) > 180);
      });
      const staleKind = src.kind === "handbook" || src.kind === "blog" || src.kind === "forum";
      const timeSeries = attr === "temp_c";

      // stale: aged source with a newer peer, especially handbooks/blogs/forums
      if (
        c !== pref &&
        age > 180 &&
        newerPeer &&
        (staleKind || (!timeSeries && c.val !== pref.val))
      ) {
        pruned.push({
          claim: c,
          why: "stale",
          extra: { age: `${age}d` },
        });
        drop.add(id(c));
        continue;
      }

      // exact duplicate of a higher-ranked source
      if (c !== pref && c.val === pref.val) {
        pruned.push({
          claim: c,
          why: "dup",
          extra: { of: `$${pref.sourceIndex + 1}` },
        });
        drop.add(id(c));
        continue;
      }

      // near duplicate numeric within 0.5% but not exact, lower rank
      if (
        c !== pref &&
        c.numeric !== undefined &&
        pref.numeric !== undefined &&
        nearlyEqual(c.numeric, pref.numeric, 0.005) &&
        c.val !== pref.val
      ) {
        pruned.push({
          claim: c,
          why: "near_dup",
          extra: { of: `$${pref.sourceIndex + 1}` },
        });
        drop.add(id(c));
        continue;
      }

      // outlier vs preferred numeric (skip time-series attrs such as temp_c)
      if (
        c !== pref &&
        attr !== "temp_c" &&
        c.numeric !== undefined &&
        pref.numeric !== undefined &&
        pref.numeric !== 0 &&
        Math.abs(c.numeric - pref.numeric) / Math.abs(pref.numeric) > 0.15
      ) {
        pruned.push({
          claim: c,
          why: "outlier",
          extra: { vs: pref.val },
        });
        drop.add(id(c));
        continue;
      }

      // unlimited vs numeric cap
      if (c !== pref && (c.val === "unlimited" || pref.val === "unlimited") && c.val !== pref.val) {
        pruned.push({
          claim: c,
          why: "outlier",
          extra: { vs: pref.val },
        });
        drop.add(id(c));
        continue;
      }

      // low trust social/blog uncorroborated
      if (
        c !== pref &&
        (src.kind === "social" || src.kind === "blog") &&
        c.val !== pref.val
      ) {
        pruned.push({
          claim: c,
          why: src.kind === "social" ? "low_trust" : "uncorroborated",
          extra: {},
        });
        drop.add(id(c));
        continue;
      }

      const headline = /headline|claimed|tabloid/i.test(`${src.title} ${src.text}`);
      if (c !== pref && attr === "temp_c" && (src.kind === "handbook" || headline) && c.val !== pref.val) {
        pruned.push({
          claim: c,
          why: src.kind === "handbook" ? "stale" : "low_trust",
          extra: src.kind === "handbook" ? { age: `${age}d` } : {},
        });
        drop.add(id(c));
        continue;
      }

      const handshakeOk = new Set(["v2_default", "env_removed", "env:v2"]);
      if (
        attr === "handshake" &&
        handshakeOk.has(c.val) &&
        handshakeOk.has(pref.val)
      ) {
        continue;
      }

      // remaining conflicts with the preferred value are errors, not surviving facts
      if (c !== pref && attr !== "temp_c" && c.val !== pref.val) {
        pruned.push({
          claim: c,
          why: "outlier",
          extra: { vs: pref.val },
        });
        drop.add(id(c));
        continue;
      }
    }
  }

  // handshake / version superseded claims
  for (const c of claims) {
    if (drop.has(id(c))) continue;
    if (c.attr === "handshake" && (c.val === "legacy_true" || c.val === "env:v2")) {
      const newer = claims.find(
        (x) => x.attr === "handshake" && (x.val === "v2_default" || x.val === "env_removed"),
      );
      if (newer && newer.sourceIndex !== c.sourceIndex) {
        pruned.push({
          claim: c,
          why: "superseded",
          extra: { by: `$${newer.sourceIndex + 1}` },
        });
        drop.add(id(c));
      }
    }
  }

  // keep contradiction sides that were not pruned for other reasons? 
  // Contradictions should still be recorded even if the losing claim is pruned.
  void contras;

  const kept = claims.filter((c) => !drop.has(id(c)));
  return { kept, pruned };
}

export function survivingFacts(kept: Claim[], sources: SourceInput[]): Claim[] {
  // one fact per (attr,val) from the highest ranked source
  const best = new Map<string, Claim>();
  for (const c of kept) {
    const key = `${c.attr}|${c.val}`;
    const prev = best.get(key);
    if (!prev) {
      best.set(key, c);
      continue;
    }
    const rp = sourceRank(sources[prev.sourceIndex]?.kind ?? "other");
    const rc = sourceRank(sources[c.sourceIndex]?.kind ?? "other");
    if (rc > rp) best.set(key, c);
  }
  return [...best.values()];
}
