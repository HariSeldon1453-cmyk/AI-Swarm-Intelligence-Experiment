const SCALE: Record<string, number> = {
  k: 1e3,
  thousand: 1e3,
  m: 1e6,
  million: 1e6,
  mm: 1e6,
  b: 1e9,
  bn: 1e9,
  billion: 1e9,
  t: 1e12,
  trillion: 1e12,
};

export function slugify(input: string, max = 32): string {
  const s = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, max);
  return s || "q";
}

export function hostPath(url: string): { host: string; path: string } {
  try {
    const u = new URL(url);
    return {
      host: u.host.replace(/[^A-Za-z0-9.-]/g, ""),
      path: (u.pathname || "/").replace(/[^A-Za-z0-9_./-]/g, "").slice(0, 64) || "/",
    };
  } catch {
    return { host: "local", path: "/" };
  }
}

export function parseNumberish(raw: string): number | null {
  const cleaned = raw
    .replace(/[$,%\s]/g, "")
    .replace(/,/g, "")
    .replace(/^[^\d+-]+/, "")
    .replace(/[^\d]+$/, "");
  if (!cleaned || !/\d/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function normalizeMagnitude(num: string, scale?: string): string {
  const n = parseNumberish(num);
  if (n === null) return num;
  const mul = scale ? SCALE[scale.toLowerCase()] ?? 1 : 1;
  return formatSci(n * mul);
}

export function formatSci(n: number): string {
  if (!Number.isFinite(n)) return "nan";
  const abs = Math.abs(n);
  if (abs !== 0 && (abs >= 1e6 || abs < 1e-3)) {
    const exp = Math.floor(Math.log10(abs));
    const mant = n / 10 ** exp;
    const mantStr = trimNum(mant);
    return `${mantStr}e${exp}`;
  }
  return trimNum(n);
}

export function trimNum(n: number): string {
  const s = n.toFixed(6).replace(/\.?0+$/, "");
  return s === "-0" ? "0" : s;
}

export function normalizePercent(raw: string): string {
  const n = parseNumberish(raw.replace("%", ""));
  if (n === null) return raw;
  return `${trimNum(n)}pct`;
}

export function daysBetween(a: string, b: string): number {
  const da = Date.parse(a);
  const db = Date.parse(b);
  if (!Number.isFinite(da) || !Number.isFinite(db)) return 0;
  return Math.round((db - da) / 86_400_000);
}

export function nearlyEqual(a: number, b: number, rel = 0.005, abs = 1e-9): boolean {
  const diff = Math.abs(a - b);
  if (diff <= abs) return true;
  const scale = Math.max(Math.abs(a), Math.abs(b), abs);
  return diff / scale <= rel;
}

export function numericDelta(a: number, b: number): string {
  const d = a - b;
  const sign = d > 0 ? "+" : "";
  return `${sign}${formatSci(d)}`;
}

export function sourceRank(kind: string): number {
  switch (kind) {
    case "filing":
      return 100;
    case "changelog":
      return 94;
    case "transcript":
      return 92;
    case "docs":
      return 88;
    case "issue":
      return 80;
    case "news":
      return 74;
    case "rag":
      return 60;
    case "handbook":
      return 58;
    case "forum":
      return 48;
    case "blog":
      return 40;
    case "social":
      return 22;
    default:
      return 50;
  }
}

export function kindConfidence(kind: string): number {
  return Math.min(0.99, Math.max(0.2, sourceRank(kind) / 100));
}
