import type { InternEntry, SieveDocument } from "./types";

function intern(doc: SieveDocument | null, ref: string): string {
  const e = doc?.interns.find((x) => x.ref === ref);
  if (!e) return ref;
  return `${e.ref} ${e.k} [${e.t}${e.d ? " " + e.d : ""}]`;
}

export function decodeLine(line: string, doc: SieveDocument | null): string {
  const t = line.trim();
  if (!t) return "";
  if (t.startsWith("H ")) {
    return "Header: protocol version, query slug, source count, record count.";
  }
  if (/^\$[1-9][0-9]*\s/.test(t)) {
    const ref = t.split(/\s+/)[0];
    const e: InternEntry | undefined = doc?.interns.find((x) => x.ref === ref);
    if (!e) return `Intern ${ref}`;
    return `Intern ${e.ref}: ${e.k}, type ${e.t}${e.d ? ", dated " + e.d : ""}${e.host ? ", host " + e.host : ""}. Repeated citations use ${e.ref} instead of the URL.`;
  }
  if (t.startsWith("! ")) {
    const src = t.split(/\s+/)[1] ?? "";
    return `Verified or surviving fact from ${intern(doc, src)}.`;
  }
  if (t.startsWith("^ ")) {
    return "Explicit contradiction with both sides, preferred source, reason, and delta.";
  }
  if (t.startsWith("- ")) {
    const src = t.split(/\s+/)[1] ?? "";
    return `Pruned claim from ${intern(doc, src)} (stale, duplicate, outlier, or low trust).`;
  }
  if (t.startsWith("? ")) {
    return "Uncertainty bound: closed interval and coverage probability.";
  }
  if (t.startsWith("> ")) {
    return "Relational edge between interned sources.";
  }
  if (t.startsWith("/ ")) {
    return "Open knowledge gap: the query asked for this attribute and no source closed it.";
  }
  return "Unrecognized line. The validator will reject this if it is prose or off-grammar.";
}

export function decodeDocument(doc: SieveDocument): string[] {
  return doc.text
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => decodeLine(l, doc));
}
