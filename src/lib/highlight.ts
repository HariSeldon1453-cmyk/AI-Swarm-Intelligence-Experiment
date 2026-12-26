export type TokenKind =
  | "sigil"
  | "ref"
  | "key"
  | "val"
  | "num"
  | "rel"
  | "plain"
  | "bad";

export interface HiToken {
  text: string;
  kind: TokenKind;
}

const RELS = new Set([
  "supports",
  "contradicts",
  "supersedes",
  "cites",
  "duplicates",
  "near_dup",
]);

export function highlightLine(line: string): HiToken[] {
  if (!line) return [];
  const parts = line.split(/(\s+)/);
  const out: HiToken[] = [];
  let i = 0;
  for (const part of parts) {
    if (/^\s+$/.test(part)) {
      out.push({ text: part, kind: "plain" });
      continue;
    }
    if (i === 0 && /^(H|[!^?\/>\-]|\$[1-9][0-9]*)$/.test(part)) {
      out.push({ text: part, kind: part.startsWith("$") ? "ref" : "sigil" });
    } else if (/^\$[1-9][0-9]*$/.test(part)) {
      out.push({ text: part, kind: "ref" });
    } else if (RELS.has(part)) {
      out.push({ text: part, kind: "rel" });
    } else if (part.includes("=")) {
      const eq = part.indexOf("=");
      const key = part.slice(0, eq);
      const val = part.slice(eq + 1);
      out.push({ text: key, kind: "key" });
      out.push({ text: "=", kind: "plain" });
      const valKind: TokenKind = /^\$[1-9]/.test(val)
        ? "ref"
        : /^[+-]?(?:\d|\.\d)/.test(val)
          ? "num"
          : "val";
      out.push({ text: val, kind: valKind });
    } else {
      out.push({ text: part, kind: "bad" });
    }
    i++;
  }
  return out;
}

export function lineClass(line: string): string {
  const s = line.trim()[0];
  if (line.trim().startsWith("H ")) return "ln-h";
  if (line.trim().startsWith("$")) return "ln-i";
  if (s === "!") return "ln-f";
  if (s === "^") return "ln-c";
  if (s === "-") return "ln-p";
  if (s === "?") return "ln-b";
  if (s === ">") return "ln-e";
  if (s === "/") return "ln-g";
  return "ln-x";
}
