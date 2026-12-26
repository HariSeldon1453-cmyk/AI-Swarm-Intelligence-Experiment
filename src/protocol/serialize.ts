import type {
  BoundRecord,
  ContraRecord,
  EdgeRecord,
  FactRecord,
  GapRecord,
  HeaderRecord,
  InternEntry,
  PruneRecord,
  SieveDocument,
  SieveRecord,
} from "./types";

function kv(key: string, value: string | number | undefined): string | null {
  if (value === undefined || value === "") return null;
  return `${key}=${value}`;
}

function join(parts: Array<string | null | undefined>): string {
  return parts.filter((p): p is string => Boolean(p)).join(" ");
}

export function serializeHeader(h: HeaderRecord): string {
  return join([
    "H",
    kv("v", h.v),
    kv("q", h.q),
    kv("nsrc", h.nsrc),
    kv("nrec", h.nrec),
    ...Object.entries(h.extra).map(([k, v]) => kv(k, v)),
  ]);
}

export function serializeIntern(e: InternEntry): string {
  return join([
    e.ref,
    kv("k", e.k),
    kv("t", e.t),
    kv("d", e.d),
    kv("host", e.host),
    kv("path", e.path),
  ]);
}

export function serializeFact(r: FactRecord): string {
  return join([
    "!",
    r.src,
    kv("attr", r.attr),
    kv("val", r.val),
    kv("c", r.c),
    kv("u", r.u),
    kv("q", r.q),
    ...Object.entries(r.extra).map(([k, v]) => kv(k, v)),
  ]);
}

export function serializeContra(r: ContraRecord): string {
  return join([
    "^",
    kv("attr", r.attr),
    kv("a", r.a),
    kv("b", r.b),
    kv("d", r.d),
    kv("pref", r.pref),
    kv("why", r.why),
    kv("c", r.c),
    ...Object.entries(r.extra).map(([k, v]) => kv(k, v)),
  ]);
}

export function serializePrune(r: PruneRecord): string {
  return join([
    "-",
    r.src,
    kv("attr", r.attr),
    kv("val", r.val),
    kv("why", r.why),
    ...Object.entries(r.extra).map(([k, v]) => kv(k, v)),
  ]);
}

export function serializeBound(r: BoundRecord): string {
  return join([
    "?",
    kv("attr", r.attr),
    kv("lo", r.lo),
    kv("hi", r.hi),
    kv("p", r.p),
    kv("u", r.u),
    ...Object.entries(r.extra).map(([k, v]) => kv(k, v)),
  ]);
}

export function serializeEdge(r: EdgeRecord): string {
  return join([
    ">",
    r.from,
    r.rel,
    r.to,
    kv("attr", r.attr),
    ...Object.entries(r.extra).map(([k, v]) => kv(k, v)),
  ]);
}

export function serializeGap(r: GapRecord): string {
  return join([
    "/",
    kv("attr", r.attr),
    kv("src", r.src),
    ...Object.entries(r.extra).map(([k, v]) => kv(k, v)),
  ]);
}

export function serializeRecord(r: SieveRecord): string {
  switch (r.type) {
    case "fact":
      return serializeFact(r);
    case "contra":
      return serializeContra(r);
    case "prune":
      return serializePrune(r);
    case "bound":
      return serializeBound(r);
    case "edge":
      return serializeEdge(r);
    case "gap":
      return serializeGap(r);
  }
}

export function serializeDocument(doc: SieveDocument): string {
  const lines = [
    serializeHeader(doc.header),
    ...doc.interns.map(serializeIntern),
    ...doc.records.map(serializeRecord),
  ];
  return lines.join("\n") + "\n";
}

export function canonicalConfidence(n: number): string {
  return n.toFixed(2).replace(/0$/, "").replace(/\.$/, "");
}
