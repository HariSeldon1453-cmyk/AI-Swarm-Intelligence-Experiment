import { REF_RE } from "./grammar";
import { parseSieve } from "./parser";
import type {
  SelfCheckAxis,
  SelfCheckAxisId,
  SelfCheckIssue,
  SelfCheckReport,
  SieveDocument,
  SieveRecord,
} from "./types";
import { detectProse, validateSieve } from "./validator";

export const SELF_CHECK_AXES: SelfCheckAxisId[] = [
  "zero_prose",
  "referential_integrity",
  "logical_consistency",
  "grammar",
];

const GRAMMAR_SKIP = new Set(["E_UNDEF"]);

function issue(
  axis: SelfCheckAxisId,
  code: string,
  message: string,
  line?: number,
  severity: SelfCheckIssue["severity"] = "error",
): SelfCheckIssue {
  return { axis, code, message, line, severity };
}

function axisResult(id: SelfCheckAxisId, issues: SelfCheckIssue[]): SelfCheckAxis {
  return {
    id,
    passed: issues.filter((x) => x.severity === "error").length === 0,
    issues,
  };
}

function flatten(checks: SelfCheckAxis[]): SelfCheckIssue[] {
  return checks.flatMap((c) => c.issues.filter((x) => x.severity === "error"));
}

function internIdsFromText(text: string): Set<string> {
  const defined = new Set<string>();
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const tok = line.trim().split(/\s+/)[0] ?? "";
    if (REF_RE.test(tok) && line.includes("=")) defined.add(tok);
  }
  return defined;
}

function refsOnLine(line: string): string[] {
  const refs: string[] = [];
  for (const tok of line.trim().split(/\s+/)) {
    if (REF_RE.test(tok)) refs.push(tok);
    const side = tok.match(/^[a-z][a-z0-9_]*=(\$[1-9][0-9]*)(?::[^\s]+)?$/);
    if (side) refs.push(side[1]);
  }
  return refs;
}

function collectRecordRefs(rec: SieveRecord): Array<{ ref: string; line: number }> {
  const out: Array<{ ref: string; line: number }> = [];
  const add = (ref: string | undefined) => {
    if (ref && REF_RE.test(ref)) out.push({ ref, line: rec.line });
  };
  if (rec.type === "fact" || rec.type === "prune") add(rec.src);
  if (rec.type === "edge") {
    add(rec.from);
    add(rec.to);
  }
  if (rec.type === "contra") {
    add(rec.pref);
    add(rec.a.split(":")[0]);
    add(rec.b.split(":")[0]);
  }
  if (rec.type === "gap") add(rec.src);
  for (const v of Object.values(rec.extra)) {
    if (REF_RE.test(v)) add(v);
    const side = v.match(/^(\$[1-9][0-9]*):/);
    if (side) add(side[1]);
  }
  return out;
}

function pruneCoversFact(
  prune: Extract<SieveRecord, { type: "prune" }>,
  fact: Extract<SieveRecord, { type: "fact" }>,
): boolean {
  if (prune.src !== fact.src) return false;
  if (prune.attr && prune.attr !== fact.attr) return false;
  if (prune.val && prune.val !== fact.val) return false;
  return true;
}

function zeroProseIssues(text: string): SelfCheckIssue[] {
  const validation = validateSieve(text);
  const issues: SelfCheckIssue[] = detectProse(text).map((p) =>
    issue("zero_prose", p.code, p.message, p.line, p.severity),
  );
  if (validation.proseTokens !== 0) {
    issues.push(
      issue(
        "zero_prose",
        "C_PROSE_TOKENS",
        `prose token count must be 0, got ${validation.proseTokens}`,
      ),
    );
  }
  if (!validation.zeroProse && issues.length === 0) {
    issues.push(issue("zero_prose", "C_PROSE", "sentence leakage detected"));
  }
  return issues;
}

function grammarIssues(text: string): SelfCheckIssue[] {
  const parsed = parseSieve(text);
  const issues: SelfCheckIssue[] = [];
  for (const p of parsed.issues) {
    if (GRAMMAR_SKIP.has(p.code)) continue;
    if (p.code === "E_NSRC" || p.code === "E_NREC") continue;
    if (p.severity !== "error") continue;
    issues.push(issue("grammar", p.code, p.message, p.line, "error"));
  }
  if (!parsed.document) {
    if (issues.length === 0) {
      issues.push(issue("grammar", "E_EMPTY", "document failed to parse"));
    }
    return issues;
  }
  const doc = parsed.document;
  const sourceInterns = doc.interns.filter((x) => x.t !== "entity" && x.t !== "query");
  if (doc.header.nsrc !== sourceInterns.length) {
    issues.push(
      issue(
        "grammar",
        "E_NSRC",
        `nsrc=${doc.header.nsrc} does not match intern source count ${sourceInterns.length}`,
        doc.header.line,
      ),
    );
  }
  if (doc.header.nrec !== doc.records.length) {
    issues.push(
      issue(
        "grammar",
        "E_NREC",
        `nrec=${doc.header.nrec} does not match record count ${doc.records.length}`,
        doc.header.line,
      ),
    );
  }
  return dedupeIssues(issues);
}

function referentialIssues(text: string, doc: SieveDocument | null): SelfCheckIssue[] {
  const issues: SelfCheckIssue[] = [];
  const defined = doc ? new Set(doc.interns.map((x) => x.ref)) : internIdsFromText(text);
  if (doc) {
    const ids = doc.interns.map((x) => x.n).sort((a, b) => a - b);
    for (let i = 0; i < ids.length; i++) {
      if (ids[i] !== i + 1) {
        issues.push(
          issue("referential_integrity", "E_DENSE", "intern ids must be dense starting at $1"),
        );
        break;
      }
    }
    for (const rec of doc.records) {
      for (const { ref, line } of collectRecordRefs(rec)) {
        if (!defined.has(ref)) {
          issues.push(
            issue(
              "referential_integrity",
              "E_UNDEF",
              `dangling intern ${ref}`,
              line,
            ),
          );
        }
      }
    }
  }

  const lines = text.replace(/\r\n/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    const head = trimmed.split(/\s+/)[0] ?? "";
    const isIntern = REF_RE.test(head) && trimmed.includes("=");
    if (isIntern) continue;
    for (const ref of refsOnLine(trimmed)) {
      if (!defined.has(ref)) {
        issues.push(
          issue(
            "referential_integrity",
            "E_UNDEF",
            `dangling intern ${ref}`,
            i + 1,
          ),
        );
      }
    }
  }
  return dedupeIssues(issues);
}

function logicalIssues(doc: SieveDocument | null): SelfCheckIssue[] {
  if (!doc) {
    return [issue("logical_consistency", "C_UNPARSED", "cannot check logic on an unparsed document")];
  }
  const issues: SelfCheckIssue[] = [];
  const facts = doc.records.filter((r): r is Extract<SieveRecord, { type: "fact" }> => r.type === "fact");
  const prunes = doc.records.filter((r): r is Extract<SieveRecord, { type: "prune" }> => r.type === "prune");
  const contras = doc.records.filter((r): r is Extract<SieveRecord, { type: "contra" }> => r.type === "contra");
  const defined = new Set(doc.interns.map((x) => x.ref));

  for (const fact of facts) {
    for (const prune of prunes) {
      if (pruneCoversFact(prune, fact)) {
        issues.push(
          issue(
            "logical_consistency",
            "C_FACT_PRUNE",
            `fact ${fact.src} attr=${fact.attr} val=${fact.val} is also pruned`,
            prune.line,
          ),
        );
      }
    }
  }

  for (const c of contras) {
    const aRef = c.a.split(":")[0];
    const bRef = c.b.split(":")[0];
    const aVal = c.a.slice(aRef.length + 1);
    const bVal = c.b.slice(bRef.length + 1);
    if (aRef === bRef) {
      issues.push(
        issue(
          "logical_consistency",
          "C_CONTRA_SAME",
          `contradiction sides must cite distinct sources, both are ${aRef}`,
          c.line,
        ),
      );
    }
    if (aVal === bVal) {
      issues.push(
        issue(
          "logical_consistency",
          "C_CONTRA_EQUAL",
          `contradiction sides must carry distinct values, both are ${aVal}`,
          c.line,
        ),
      );
    }
    if (c.pref !== aRef && c.pref !== bRef) {
      issues.push(
        issue(
          "logical_consistency",
          "C_CONTRA_PREF",
          `pref=${c.pref} is not one of the contradiction sides`,
          c.line,
        ),
      );
    }
    if (!defined.has(aRef) || !defined.has(bRef) || !defined.has(c.pref)) {
      issues.push(
        issue(
          "logical_consistency",
          "C_CONTRA_REF",
          "contradiction cites a source that is not interned",
          c.line,
        ),
      );
    }
  }

  return issues;
}

function dedupeIssues(issues: SelfCheckIssue[]): SelfCheckIssue[] {
  const seen = new Set<string>();
  const out: SelfCheckIssue[] = [];
  for (const item of issues) {
    const key = `${item.axis}|${item.code}|${item.line ?? 0}|${item.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export function inspectSieve(text: string): {
  passed: boolean;
  checks: SelfCheckAxis[];
  issues: SelfCheckIssue[];
  document: SieveDocument | null;
} {
  const parsed = parseSieve(text);
  const checks: SelfCheckAxis[] = [
    axisResult("zero_prose", zeroProseIssues(text)),
    axisResult("referential_integrity", referentialIssues(text, parsed.document)),
    axisResult("logical_consistency", logicalIssues(parsed.document)),
    axisResult("grammar", grammarIssues(text)),
  ];
  const issues = flatten(checks);
  return {
    passed: checks.every((c) => c.passed),
    checks,
    issues,
    document: parsed.document,
  };
}

export function snapshotReport(text: string): SelfCheckReport {
  const snap = inspectSieve(text);
  return {
    passed: snap.passed,
    attempts: 1,
    checks: snap.checks,
    repairedIssues: [],
    remainingIssues: snap.issues,
    trace: [
      {
        attempt: 1,
        action: "inspect",
        passed: snap.passed,
        ir: text,
        checks: snap.checks,
        issues: snap.issues,
      },
    ],
  };
}

export function issueKey(item: SelfCheckIssue): string {
  return `${item.axis}|${item.code}|${item.message}`;
}

export function diffRepaired(
  before: SelfCheckIssue[],
  after: SelfCheckIssue[],
): SelfCheckIssue[] {
  const remain = new Set(after.map(issueKey));
  return before.filter((item) => !remain.has(issueKey(item)));
}

