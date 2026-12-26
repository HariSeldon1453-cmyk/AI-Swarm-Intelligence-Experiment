import {
  MARKDOWN_RE,
  PROSE_PUNCT_RE,
  PROSE_STOPWORDS,
  SENTENCE_RE,
} from "./grammar";
import { parseSieve } from "./parser";
import { countTokens } from "./tokenizer";
import type { ParseIssue, ValidationResult } from "./types";

function proseIssuesForLine(line: string, lineNo: number): ParseIssue[] {
  const issues: ParseIssue[] = [];
  const trimmed = line.trim();
  if (!trimmed) return issues;

  const sieveLine = /^(?:H\s|\$[1-9][0-9]*\s|[!^?\/>\-]\s)/.test(trimmed);
  if (!sieveLine && MARKDOWN_RE.test(trimmed)) {
    issues.push({
      line: lineNo,
      code: "P_MD",
      message: "markdown fluff is rejected on the wire",
      severity: "error",
    });
  }
  if (/^#{1,6}\s/.test(trimmed) || /\*\*[^*]+\*\*/.test(trimmed) || /`{1,3}/.test(trimmed)) {
    issues.push({
      line: lineNo,
      code: "P_MD",
      message: "markdown fluff is rejected on the wire",
      severity: "error",
    });
  }
  if (SENTENCE_RE.test(trimmed) || PROSE_PUNCT_RE.test(trimmed)) {
    issues.push({
      line: lineNo,
      code: "P_SENT",
      message: "natural-language sentence detected",
      severity: "error",
    });
  }

  const words = trimmed
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);
  const hits = words.filter((w) => PROSE_STOPWORDS.has(w));
  // Allow stopwords only when they appear as key=value atoms? They shouldn't.
  // Relation names are not stopwords. 'near_dup' splits to near, dup.
  if (hits.length >= 1 && /\s/.test(trimmed) && !/^[H!$^?\/>-]/.test(trimmed) && !/^\$[1-9]/.test(trimmed)) {
    issues.push({
      line: lineNo,
      code: "P_STOP",
      message: `prose stopword(s): ${[...new Set(hits)].slice(0, 6).join(",")}`,
      severity: "error",
    });
  } else if (hits.length >= 2) {
    issues.push({
      line: lineNo,
      code: "P_STOP",
      message: `prose stopword(s): ${[...new Set(hits)].slice(0, 6).join(",")}`,
      severity: "error",
    });
  }

  // Free-standing English: a line with 4+ alphabetic words and no '=' is prose.
  const alphaWords = trimmed.split(/\s+/).filter((w) => /^[A-Za-z]{2,}$/.test(w));
  if (alphaWords.length >= 4 && !trimmed.includes("=")) {
    issues.push({
      line: lineNo,
      code: "P_FREE",
      message: "free prose tokens without key=value structure",
      severity: "error",
    });
  }

  if (/["“”]/.test(trimmed)) {
    issues.push({
      line: lineNo,
      code: "P_QUOTE",
      message: "quoted prose strings are rejected; intern or atomize values",
      severity: "error",
    });
  }

  return issues;
}

export function detectProse(text: string): ParseIssue[] {
  const issues: ParseIssue[] = [];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    issues.push(...proseIssuesForLine(lines[i], i + 1));
  }
  return issues;
}

export function validateSieve(text: string): ValidationResult {
  const prose = detectProse(text);
  const parsed = parseSieve(text);
  const issues = [...prose, ...parsed.issues];

  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const nonempty = lines.filter((l) => l.trim().length > 0);
  const proseLines = new Set(prose.filter((p) => p.severity === "error").map((p) => p.line));
  const grammarFailLines = new Set(
    parsed.issues.filter((p) => p.severity === "error").map((p) => p.line),
  );
  const bad = new Set([...proseLines, ...grammarFailLines]);
  const zeroProseScore =
    nonempty.length === 0 ? 0 : Math.max(0, 1 - bad.size / nonempty.length);

  let proseTokens = 0;
  for (const lineNo of proseLines) {
    proseTokens += countTokens(lines[lineNo - 1] ?? "");
  }

  const errors = issues.filter((x) => x.severity === "error");
  const zeroProse = prose.filter((p) => p.severity === "error").length === 0;

  return {
    ok: errors.length === 0 && parsed.ok && zeroProse,
    zeroProse,
    zeroProseScore: Number(zeroProseScore.toFixed(4)),
    proseTokens,
    issues,
    document: parsed.document,
  };
}

export function lintSieve(text: string): ValidationResult {
  return validateSieve(text);
}
