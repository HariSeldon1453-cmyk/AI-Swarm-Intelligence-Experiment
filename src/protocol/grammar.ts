import type { RelKind, SourceKind } from "./types";

export const SIGILS = {
  header: "H",
  intern: "$",
  fact: "!",
  contra: "^",
  prune: "-",
  bound: "?",
  edge: ">",
  gap: "/",
} as const;

export const RELS: RelKind[] = [
  "supports",
  "contradicts",
  "supersedes",
  "cites",
  "duplicates",
  "near_dup",
];

export const SOURCE_KINDS: SourceKind[] = [
  "filing",
  "transcript",
  "docs",
  "changelog",
  "news",
  "issue",
  "forum",
  "blog",
  "social",
  "handbook",
  "rag",
  "other",
];

export const INTERN_KINDS: Array<SourceKind | "entity" | "query"> = [
  ...SOURCE_KINDS,
  "entity",
  "query",
];

export const KEY_RE = /^[a-z][a-z0-9_]*$/;
export const REF_RE = /^\$[1-9][0-9]*$/;
export const NAT_RE = /^[1-9][0-9]*$/;
export const NUMBER_RE = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/;
export const ATOM_RE = /^[A-Za-z0-9_.:/+%-]+$/;
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const PAIR_RE = /^([a-z][a-z0-9_]*)=([^\s]+)$/;

export const HEADER_REQUIRED = ["v", "q", "nsrc", "nrec"] as const;
export const INTERN_REQUIRED = ["k", "t"] as const;
export const FACT_REQUIRED = ["attr", "val", "c"] as const;
export const CONTRA_REQUIRED = ["attr", "a", "b", "pref", "why", "c"] as const;
export const PRUNE_REQUIRED = ["why"] as const;
export const BOUND_REQUIRED = ["attr", "lo", "hi", "p"] as const;
export const GAP_REQUIRED = ["attr", "src"] as const;

/** Function words that never appear as free tokens on the SieveIR wire. */
export const PROSE_STOPWORDS = new Set([
  "the",
  "a",
  "an",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "this",
  "that",
  "these",
  "those",
  "with",
  "from",
  "have",
  "has",
  "had",
  "which",
  "their",
  "there",
  "would",
  "could",
  "should",
  "about",
  "according",
  "because",
  "however",
  "therefore",
  "although",
  "while",
  "where",
  "when",
  "what",
  "who",
  "whom",
  "whose",
  "into",
  "onto",
  "than",
  "then",
  "them",
  "they",
  "we",
  "you",
  "your",
  "our",
  "and",
  "but",
  "or",
  "if",
  "of",
  "to",
  "for",
  "on",
  "in",
  "at",
  "by",
  "as",
  "it",
  "its",
  "not",
  "no",
  "yes",
  "also",
  "just",
  "only",
  "very",
  "more",
  "most",
  "some",
  "any",
  "all",
  "each",
  "other",
  "such",
  "said",
  "says",
  "reported",
  "accordingly",
]);

export const MARKDOWN_RE =
  /(^#{1,6}\s)|(^\s*[-*+]\s+\S)|(\*\*[^*]+\*\*)|(`{1,3})|(^\s*>\s+\S)|(\[[^\]]+\]\([^)]+\))/;

export const SENTENCE_RE = /[A-Z][a-z]{2,}(?:\s+[a-z]{2,}){2,}/;
export const PROSE_PUNCT_RE = /[.!?]["')\]]?\s+[A-Z]/;

export function isValue(token: string): boolean {
  return REF_RE.test(token) || NUMBER_RE.test(token) || ATOM_RE.test(token);
}

export function parseRef(token: string): number | null {
  if (!REF_RE.test(token)) return null;
  return Number(token.slice(1));
}
