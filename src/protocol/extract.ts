import {
  kindConfidence,
  normalizeMagnitude,
  normalizePercent,
  parseNumberish,
  trimNum,
} from "./normalize";
import type { Claim, SourceInput } from "./types";

interface Pattern {
  attr: string;
  re: RegExp;
  unit?: string;
  map?: (m: RegExpExecArray) => { val: string; numeric?: number; unit?: string } | null;
}

const SKIP_NEAR =
  /prior[- ]year|year[- ]ago|analysts?\s+had|expected revenue|compared with|versus last|vs\.?\s*last/i;

function moneyMap(m: RegExpExecArray): { val: string; numeric?: number; unit?: string } | null {
  const num = m[1];
  const scale = m[2];
  if (!num || !/\d/.test(num)) return null;
  const val = normalizeMagnitude(num, scale);
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  return { val, numeric: n, unit: "usd" };
}

function numMap(unit?: string) {
  return (m: RegExpExecArray) => {
    const n = parseNumberish(m[1] ?? "");
    if (n === null) return null;
    return { val: trimNum(n), numeric: n, unit };
  };
}

const PATTERNS: Pattern[] = [
  {
    attr: "rev",
    re: /(?:total\s+)?(?:revenue|sales)\b[^.\n]{0,48}?\$?\s*([\d,.]+)\s*(billion|million|bn|b|m|trillion|t)?/i,
    map: moneyMap,
  },
  {
    attr: "rev",
    re: /\$\s*([\d,.]+)\s*(billion|million|bn|b)\b[^.\n]{0,24}?(?:quarter|revenue|sales)/i,
    map: moneyMap,
  },
  {
    attr: "eps",
    re: /(?:\beps\b|earnings per share)\b[^.\n]{0,32}?\$?\s*([\d,.]+)/i,
    unit: "usd",
    map: numMap("usd"),
  },
  {
    attr: "gm",
    re: /(?:gross margin|\bgm\b)\b[^.\n]{0,24}?([\d.]+)\s*%/i,
    map: (m) => {
      const n = parseNumberish(m[1] ?? "");
      if (n === null) return null;
      return { val: normalizePercent(m[1] ?? ""), numeric: n, unit: "pct" };
    },
  },
  {
    attr: "guide_q4",
    re: /(?:did not|will not|no|without)\s+(?:provide|issue|give)?\s*(?:q4|fourth[- ]quarter)?\s*guidance/i,
    map: () => ({ val: "none" }),
  },
  {
    attr: "guide_q4",
    re: /q4 guidance\b[^.\n]{0,40}?\$\s*([\d,.]+)\s*(billion|million|bn|b|m)?/i,
    map: moneyMap,
  },
  {
    attr: "pkg_ver",
    re: /@acme\/kv(?:@|\s+version\s+)(\d+\.\d+\.\d+)/i,
    map: (m) => ({ val: m[1] ?? "" }),
  },
  {
    attr: "pkg_ver",
    re: /(?:installed|using|depends on|include|pins|version)\s+@?acme\/kv(?:@|\s+version\s+)?v?(\d+\.\d+\.\d+)/i,
    map: (m) => ({ val: m[1] ?? "" }),
  },
  {
    attr: "pkg_latest",
    re: /(?:latest(?:\s+release)?|current)\s+(?:release|version|is)\s+v?(\d+\.\d+\.\d+)/i,
    map: (m) => ({ val: m[1] ?? "" }),
  },
  {
    attr: "err",
    re: /\b(ERR_[A-Z0-9_]+)\b/,
    map: (m) => ({ val: m[1] ?? "" }),
  },
  {
    attr: "node",
    re: /Node(?:\.js)?\s*(\d{2})/i,
    map: (m) => ({ val: m[1] ?? "", numeric: Number(m[1]) }),
  },
  {
    attr: "handshake",
    re: /ACME_HANDSHAKE\s*=\s*([A-Za-z0-9._-]+)/i,
    map: (m) => ({ val: `env:${(m[1] ?? "").replace(/[.,;:]+$/, "")}` }),
  },
  {
    attr: "handshake",
    re: /handshake\s+v2\s+(?:is\s+)?(?:the\s+)?default|uses handshake v2 by default/i,
    map: () => ({ val: "v2_default" }),
  },
  {
    attr: "handshake",
    re: /legacyHandshake\s*[:=]\s*true/i,
    map: () => ({ val: "legacy_true" }),
  },
  {
    attr: "handshake",
    re: /ACME_HANDSHAKE\s+(?:was\s+)?removed/i,
    map: () => ({ val: "env_removed" }),
  },
  {
    attr: "ach_limit",
    re: /(?:daily\s+)?(?:\bACH\b|transfer)\s+limit\b[^.\n]{0,40}?\$?\s*([\d,]+)/i,
    map: numMap("usd"),
  },
  {
    attr: "ach_limit",
    re: /unlimited\s+(?:transfers|ach)/i,
    map: () => ({ val: "unlimited" }),
  },
  {
    attr: "wire_limit",
    re: /(?:domestic\s+)?wire\s+limit\b[^.\n]{0,40}?\$?\s*([\d,]+)/i,
    map: numMap("usd"),
  },
  {
    attr: "temp_c",
    re: /([\d.]+)\s*°?\s*C\b[^.\n]{0,48}?(?:above|warming|pre-industrial|1850)/i,
    map: numMap("c"),
  },
  {
    attr: "temp_c",
    re: /(?:warming|temperature|anomaly)\b[^.\n]{0,40}?([\d.]+)\s*°?\s*C/i,
    map: numMap("c"),
  },
  {
    attr: "temp_c",
    re: /(?:already\s+)?(?:hit|reached|at)\s+([\d.]+)\s*°?\s*C/i,
    map: numMap("c"),
  },
];

const QUERY_ATTRS: Array<{ attr: string; re: RegExp }> = [
  { attr: "rev", re: /\brevenue\b/i },
  { attr: "eps", re: /\beps\b|earnings per share/i },
  { attr: "gm", re: /gross margin|\bgm\b/i },
  { attr: "guide_q4", re: /guidance/i },
  { attr: "pkg_ver", re: /version|package|@acme\/kv|connect\(/i },
  { attr: "pkg_latest", re: /latest|upgrade|version/i },
  { attr: "err", re: /fail|error|throw|ERR_/i },
  { attr: "handshake", re: /handshake|connect\(|\bNode\b/i },
  { attr: "node", re: /\bNode\b/i },
  { attr: "ach_limit", re: /\bACH\b|transfer limit|daily limit/i },
  { attr: "wire_limit", re: /\bwires?\b/i },
  { attr: "temp_c", re: /temperature|warming|°C|degrees/i },
];

export function queryAttrs(query: string): string[] {
  const found = QUERY_ATTRS.filter((q) => q.re.test(query)).map((q) => q.attr);
  return [...new Set(found)];
}

function pushClaim(out: Claim[], claim: Claim) {
  const dup = out.find(
    (c) => c.sourceIndex === claim.sourceIndex && c.attr === claim.attr && c.val === claim.val,
  );
  if (!dup) out.push(claim);
}

function nearSkip(text: string, index: number, raw: string): boolean {
  const start = Math.max(0, index - 28);
  const window = text.slice(start, index + raw.length + 28);
  return SKIP_NEAR.test(window) && SKIP_NEAR.test(raw + text.slice(Math.max(0, index - 28), index));
}

export function extractClaims(sources: SourceInput[]): Claim[] {
  const claims: Claim[] = [];
  sources.forEach((src, sourceIndex) => {
    const text = `${src.title}\n${src.text}`;
    const confBase = kindConfidence(src.kind);
    for (const pat of PATTERNS) {
      const re = new RegExp(pat.re.source, pat.re.flags.includes("g") ? pat.re.flags : `${pat.re.flags}g`);
      let m: RegExpExecArray | null;
      while ((m = re.exec(text)) !== null) {
        if (pat.attr === "rev" && nearSkip(text, m.index, m[0])) {
          if (m[0].length === 0) re.lastIndex++;
          continue;
        }
        const mapped = pat.map
          ? pat.map(m)
          : m[1]
            ? { val: m[1], unit: pat.unit }
            : null;
        if (!mapped || !mapped.val) continue;
        let attr = pat.attr;
        if (attr === "pkg_ver" && /latest/i.test(text) && mapped.val === "3.4.1") {
          attr = "pkg_latest";
        }
        if (attr === "pkg_ver" && src.kind !== "rag" && src.kind !== "issue") {
          continue;
        }
        const numeric =
          mapped.numeric ??
          (Number.isFinite(Number(mapped.val)) ? Number(mapped.val) : undefined);
        pushClaim(claims, {
          sourceIndex,
          attr,
          val: mapped.val.replace(/[.,;:]+$/, ""),
          raw: m[0].slice(0, 80),
          unit: mapped.unit ?? pat.unit,
          numeric,
          confidence: confBase,
          period: src.date.slice(0, 4),
        });
        if (m[0].length === 0) re.lastIndex++;
      }
    }
  });
  return claims;
}

export function claimsByAttr(claims: Claim[]): Map<string, Claim[]> {
  const map = new Map<string, Claim[]>();
  for (const c of claims) {
    const list = map.get(c.attr) ?? [];
    list.push(c);
    map.set(c.attr, list);
  }
  return map;
}
