import {
  ATOM_RE,
  BOUND_REQUIRED,
  CONTRA_REQUIRED,
  DATE_RE,
  FACT_REQUIRED,
  GAP_REQUIRED,
  HEADER_REQUIRED,
  INTERN_KINDS,
  INTERN_REQUIRED,
  KEY_RE,
  NUMBER_RE,
  PAIR_RE,
  PRUNE_REQUIRED,
  REF_RE,
  RELS,
  isValue,
  parseRef,
} from "./grammar";
import type {
  BoundRecord,
  ContraRecord,
  EdgeRecord,
  FactRecord,
  GapRecord,
  HeaderRecord,
  InternEntry,
  ParseIssue,
  ParseResult,
  PruneRecord,
  RelKind,
  SieveDocument,
  SieveRecord,
  SourceKind,
} from "./types";

function issue(
  line: number,
  code: string,
  message: string,
  severity: ParseIssue["severity"] = "error",
): ParseIssue {
  return { line, code, message, severity };
}

function parsePairs(
  tokens: string[],
  line: number,
  issues: ParseIssue[],
): Record<string, string> | null {
  const out: Record<string, string> = {};
  for (const tok of tokens) {
    const m = PAIR_RE.exec(tok);
    if (!m) {
      issues.push(issue(line, "E_PAIR", `expected key=value, got '${tok}'`));
      return null;
    }
    const [, key, value] = m;
    if (!KEY_RE.test(key)) {
      issues.push(issue(line, "E_KEY", `illegal key '${key}'`));
      return null;
    }
    if (!isValue(value) && !DATE_RE.test(value) && !value.includes(":")) {
      // colon values like $1:4.21e9 are allowed for contra sides
      if (!/^\$[1-9][0-9]*:[^\s]+$/.test(value)) {
        issues.push(issue(line, "E_VAL", `illegal value '${value}'`));
        return null;
      }
    }
    if (out[key] !== undefined) {
      issues.push(issue(line, "E_DUPKEY", `duplicate key '${key}'`));
      return null;
    }
    out[key] = value;
  }
  return out;
}

function requireKeys(
  pairs: Record<string, string>,
  keys: readonly string[],
  line: number,
  issues: ParseIssue[],
): boolean {
  let ok = true;
  for (const k of keys) {
    if (pairs[k] === undefined) {
      issues.push(issue(line, "E_REQ", `missing required key '${k}'`));
      ok = false;
    }
  }
  return ok;
}

function takeExtra(
  pairs: Record<string, string>,
  known: readonly string[],
): Record<string, string> {
  const extra: Record<string, string> = {};
  for (const [k, v] of Object.entries(pairs)) {
    if (!known.includes(k)) extra[k] = v;
  }
  return extra;
}

function parseHeader(line: string, lineNo: number, issues: ParseIssue[]): HeaderRecord | null {
  const tokens = line.trim().split(/\s+/);
  if (tokens[0] !== "H") {
    issues.push(issue(lineNo, "E_HEADER", "document must start with H"));
    return null;
  }
  const pairs = parsePairs(tokens.slice(1), lineNo, issues);
  if (!pairs) return null;
  if (!requireKeys(pairs, HEADER_REQUIRED, lineNo, issues)) return null;
  const v = Number(pairs.v);
  const nsrc = Number(pairs.nsrc);
  const nrec = Number(pairs.nrec);
  if (!Number.isInteger(v) || v < 1) {
    issues.push(issue(lineNo, "E_VER", "v must be a positive integer"));
    return null;
  }
  if (!ATOM_RE.test(pairs.q)) {
    issues.push(issue(lineNo, "E_Q", "q must be a compact atom, not prose"));
    return null;
  }
  if (!Number.isInteger(nsrc) || nsrc < 0 || !Number.isInteger(nrec) || nrec < 0) {
    issues.push(issue(lineNo, "E_COUNT", "nsrc and nrec must be non-negative integers"));
    return null;
  }
  return {
    v,
    q: pairs.q,
    nsrc,
    nrec,
    extra: takeExtra(pairs, HEADER_REQUIRED),
    line: lineNo,
    raw: line,
  };
}

function parseIntern(line: string, lineNo: number, issues: ParseIssue[]): InternEntry | null {
  const tokens = line.trim().split(/\s+/);
  const n = parseRef(tokens[0] ?? "");
  if (n === null) {
    issues.push(issue(lineNo, "E_INTERN", "intern row must start with $n"));
    return null;
  }
  const pairs = parsePairs(tokens.slice(1), lineNo, issues);
  if (!pairs) return null;
  if (!requireKeys(pairs, INTERN_REQUIRED, lineNo, issues)) return null;
  if (!ATOM_RE.test(pairs.k)) {
    issues.push(issue(lineNo, "E_K", "intern k must be an atom"));
    return null;
  }
  const t = pairs.t as SourceKind | "entity" | "query";
  if (!INTERN_KINDS.includes(t)) {
    issues.push(issue(lineNo, "E_KIND", `unknown intern type '${pairs.t}'`));
  }
  if (pairs.d && !DATE_RE.test(pairs.d)) {
    issues.push(issue(lineNo, "E_DATE", "d must be YYYY-MM-DD"));
    return null;
  }
  return {
    ref: `$${n}`,
    n,
    k: pairs.k,
    t,
    d: pairs.d,
    host: pairs.host,
    path: pairs.path,
    title: pairs.title,
  };
}

function parseFact(
  tokens: string[],
  line: string,
  lineNo: number,
  issues: ParseIssue[],
): FactRecord | null {
  const src = tokens[1];
  if (!src || !REF_RE.test(src)) {
    issues.push(issue(lineNo, "E_FACT", "fact must be '! $n attr=... val=... c=...'"));
    return null;
  }
  const pairs = parsePairs(tokens.slice(2), lineNo, issues);
  if (!pairs) return null;
  if (!requireKeys(pairs, FACT_REQUIRED, lineNo, issues)) return null;
  const c = Number(pairs.c);
  if (!NUMBER_RE.test(pairs.c) || c < 0 || c > 1) {
    issues.push(issue(lineNo, "E_CONF", "c must be a number in [0,1]"));
    return null;
  }
  return {
    type: "fact",
    src,
    attr: pairs.attr,
    val: pairs.val,
    c,
    u: pairs.u,
    q: pairs.q,
    extra: takeExtra(pairs, [...FACT_REQUIRED, "u", "q"]),
    line: lineNo,
    raw: line,
  };
}

function parseContra(
  tokens: string[],
  line: string,
  lineNo: number,
  issues: ParseIssue[],
): ContraRecord | null {
  const pairs = parsePairs(tokens.slice(1), lineNo, issues);
  if (!pairs) return null;
  if (!requireKeys(pairs, CONTRA_REQUIRED, lineNo, issues)) return null;
  if (!/^\$[1-9][0-9]*:.+$/.test(pairs.a) || !/^\$[1-9][0-9]*:.+$/.test(pairs.b)) {
    issues.push(issue(lineNo, "E_SIDE", "a and b must be $n:value"));
    return null;
  }
  if (!REF_RE.test(pairs.pref)) {
    issues.push(issue(lineNo, "E_PREF", "pref must be a $n ref"));
    return null;
  }
  const c = Number(pairs.c);
  if (!NUMBER_RE.test(pairs.c) || c < 0 || c > 1) {
    issues.push(issue(lineNo, "E_CONF", "c must be a number in [0,1]"));
    return null;
  }
  return {
    type: "contra",
    attr: pairs.attr,
    a: pairs.a,
    b: pairs.b,
    d: pairs.d,
    pref: pairs.pref,
    why: pairs.why,
    c,
    extra: takeExtra(pairs, [...CONTRA_REQUIRED, "d"]),
    line: lineNo,
    raw: line,
  };
}

function parsePrune(
  tokens: string[],
  line: string,
  lineNo: number,
  issues: ParseIssue[],
): PruneRecord | null {
  const src = tokens[1];
  if (!src || !REF_RE.test(src)) {
    issues.push(issue(lineNo, "E_PRUNE", "prune must be '- $n attr=... why=...'"));
    return null;
  }
  const pairs = parsePairs(tokens.slice(2), lineNo, issues);
  if (!pairs) return null;
  if (!requireKeys(pairs, PRUNE_REQUIRED, lineNo, issues)) return null;
  return {
    type: "prune",
    src,
    attr: pairs.attr,
    val: pairs.val,
    why: pairs.why,
    extra: takeExtra(pairs, [...PRUNE_REQUIRED, "val"]),
    line: lineNo,
    raw: line,
  };
}

function parseBound(
  tokens: string[],
  line: string,
  lineNo: number,
  issues: ParseIssue[],
): BoundRecord | null {
  const pairs = parsePairs(tokens.slice(1), lineNo, issues);
  if (!pairs) return null;
  if (!requireKeys(pairs, BOUND_REQUIRED, lineNo, issues)) return null;
  const p = Number(pairs.p);
  if (!NUMBER_RE.test(pairs.p) || p < 0 || p > 1) {
    issues.push(issue(lineNo, "E_P", "p must be a number in [0,1]"));
    return null;
  }
  return {
    type: "bound",
    attr: pairs.attr,
    lo: pairs.lo,
    hi: pairs.hi,
    p,
    u: pairs.u,
    extra: takeExtra(pairs, [...BOUND_REQUIRED, "u"]),
    line: lineNo,
    raw: line,
  };
}

function parseEdge(
  tokens: string[],
  line: string,
  lineNo: number,
  issues: ParseIssue[],
): EdgeRecord | null {
  const from = tokens[1];
  const rel = tokens[2] as RelKind;
  const to = tokens[3];
  if (!from || !REF_RE.test(from) || !to || !REF_RE.test(to)) {
    issues.push(issue(lineNo, "E_EDGE", "edge must be '> $n rel $m'"));
    return null;
  }
  if (!RELS.includes(rel)) {
    issues.push(issue(lineNo, "E_REL", `unknown relation '${tokens[2] ?? ""}'`));
    return null;
  }
  const pairs = parsePairs(tokens.slice(4), lineNo, issues);
  if (!pairs) return null;
  return {
    type: "edge",
    from,
    rel,
    to,
    attr: pairs.attr,
    extra: takeExtra(pairs, ["attr"]),
    line: lineNo,
    raw: line,
  };
}

function parseGap(
  tokens: string[],
  line: string,
  lineNo: number,
  issues: ParseIssue[],
): GapRecord | null {
  const pairs = parsePairs(tokens.slice(1), lineNo, issues);
  if (!pairs) return null;
  if (!requireKeys(pairs, GAP_REQUIRED, lineNo, issues)) return null;
  return {
    type: "gap",
    attr: pairs.attr,
    src: pairs.src,
    extra: takeExtra(pairs, GAP_REQUIRED),
    line: lineNo,
    raw: line,
  };
}

export function parseSieve(text: string): ParseResult {
  const issues: ParseIssue[] = [];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const nonempty: Array<{ line: string; n: number }> = [];
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (raw.trim() === "") continue;
    nonempty.push({ line: raw, n: i + 1 });
  }
  if (nonempty.length === 0) {
    return {
      ok: false,
      document: null,
      issues: [issue(1, "E_EMPTY", "empty document")],
    };
  }

  const header = parseHeader(nonempty[0].line, nonempty[0].n, issues);
  const interns: InternEntry[] = [];
  const records: SieveRecord[] = [];
  const seenIntern = new Set<number>();
  let phase: "intern" | "record" = "intern";

  for (let i = 1; i < nonempty.length; i++) {
    const { line, n } = nonempty[i];
    const trimmed = line.trim();
    if (trimmed !== line) {
      issues.push(issue(n, "E_WS", "leading or trailing whitespace is not allowed", "warn"));
    }
    if (/\s{2,}/.test(trimmed)) {
      issues.push(issue(n, "E_WS", "repeated spaces waste tokens", "warn"));
    }
    const tokens = trimmed.split(/\s+/);
    const sig = tokens[0];

    if (sig.startsWith("$") && REF_RE.test(sig) && tokens[1]?.includes("=")) {
      if (phase !== "intern") {
        issues.push(issue(n, "E_ORDER", "intern rows must precede records"));
        continue;
      }
      const intern = parseIntern(trimmed, n, issues);
      if (intern) {
        if (seenIntern.has(intern.n)) {
          issues.push(issue(n, "E_DUPREF", `duplicate intern ${intern.ref}`));
        }
        seenIntern.add(intern.n);
        interns.push(intern);
      }
      continue;
    }

    phase = "record";
    let rec: SieveRecord | null = null;
    switch (sig) {
      case "!":
        rec = parseFact(tokens, trimmed, n, issues);
        break;
      case "^":
        rec = parseContra(tokens, trimmed, n, issues);
        break;
      case "-":
        rec = parsePrune(tokens, trimmed, n, issues);
        break;
      case "?":
        rec = parseBound(tokens, trimmed, n, issues);
        break;
      case ">":
        rec = parseEdge(tokens, trimmed, n, issues);
        break;
      case "/":
        rec = parseGap(tokens, trimmed, n, issues);
        break;
      default:
        issues.push(
          issue(n, "E_SIGIL", `unknown sigil '${sig}'; expected ! ^ - ? > / or $n`),
        );
    }
    if (rec) records.push(rec);
  }

  if (!header) {
    return { ok: false, document: null, issues };
  }

  const internIds = interns.map((x) => x.n).sort((a, b) => a - b);
  for (let i = 0; i < internIds.length; i++) {
    if (internIds[i] !== i + 1) {
      issues.push(issue(1, "E_DENSE", "intern ids must be dense starting at $1"));
      break;
    }
  }

  const defined = new Set(interns.map((x) => x.ref));
  const checkRef = (ref: string, line: number) => {
    if (!defined.has(ref)) {
      issues.push(issue(line, "E_UNDEF", `undefined intern ${ref}`));
    }
  };
  for (const rec of records) {
    if (rec.type === "fact" || rec.type === "prune") checkRef(rec.src, rec.line);
    if (rec.type === "edge") {
      checkRef(rec.from, rec.line);
      checkRef(rec.to, rec.line);
    }
    if (rec.type === "contra") {
      checkRef(rec.pref, rec.line);
      checkRef(rec.a.split(":")[0], rec.line);
      checkRef(rec.b.split(":")[0], rec.line);
    }
  }

  if (header.nsrc !== interns.filter((x) => x.t !== "entity" && x.t !== "query").length) {
    issues.push(
      issue(header.line, "E_NSRC", `nsrc=${header.nsrc} does not match intern source count`, "warn"),
    );
  }
  if (header.nrec !== records.length) {
    issues.push(
      issue(header.line, "E_NREC", `nrec=${header.nrec} does not match record count`, "warn"),
    );
  }

  const sourceCount = interns.filter((x) => x.t !== "entity" && x.t !== "query").length;
  if (sourceCount === 0 && records.length === 0) {
    issues.push(issue(header.line, "E_EMPTY", "document has no interned sources or records"));
  }

  const errors = issues.filter((x) => x.severity === "error");
  const document: SieveDocument = {
    header,
    interns,
    records,
    text,
  };
  return { ok: errors.length === 0, document, issues };
}
