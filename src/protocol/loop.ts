import { repairSieve } from "./repair";
import { diffRepaired, inspectSieve, snapshotReport } from "./selfcheck";

export { snapshotReport };
import type {
  SelfCheckAttempt,
  SelfCheckIssue,
  SelfCheckReport,
} from "./types";

export const MAX_SELF_CHECK_ATTEMPTS = 3;

function normalizeIr(text: string): string {
  const stripped = text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((line) => !/^\s*```/.test(line))
    .join("\n")
    .trim();
  return stripped ? `${stripped}\n` : "\n";
}

function snapshotAttempt(
  attempt: number,
  action: SelfCheckAttempt["action"],
  ir: string,
): SelfCheckAttempt {
  const snap = inspectSieve(ir);
  return {
    attempt,
    action,
    passed: snap.passed,
    ir,
    checks: snap.checks,
    issues: snap.issues,
  };
}

function reportFromTrace(
  ir: string,
  trace: SelfCheckAttempt[],
  originalIssues: SelfCheckIssue[],
): SelfCheckReport {
  const last = trace[trace.length - 1] ?? snapshotAttempt(1, "inspect", ir);
  return {
    passed: last.passed,
    attempts: trace.length,
    checks: last.checks,
    repairedIssues: diffRepaired(originalIssues, last.issues),
    remainingIssues: last.issues,
    trace,
  };
}

export function formatSelfCheckDiagnostics(report: SelfCheckReport | SelfCheckAttempt): string {
  const checks = "checks" in report ? report.checks : [];
  const issues = "remainingIssues" in report ? report.remainingIssues : report.issues;
  const lines = [
    `passed=${report.passed ? 1 : 0}`,
    `attempts=${"attempts" in report ? report.attempts : report.attempt}`,
  ];
  for (const axis of checks) {
    lines.push(`${axis.id}=${axis.passed ? "pass" : "fail"}`);
    for (const item of axis.issues) {
      lines.push(
        `  ${item.code} L${item.line ?? 0} ${item.message}`,
      );
    }
  }
  if (issues.length === 0) lines.push("remaining=none");
  return lines.join("\n");
}

export function runDeterministicSelfCheck(
  text: string,
  opts?: { repair?: boolean; maxAttempts?: number },
): { ir: string; report: SelfCheckReport } {
  const repair = opts?.repair !== false;
  const maxAttempts = Math.min(opts?.maxAttempts ?? MAX_SELF_CHECK_ATTEMPTS, MAX_SELF_CHECK_ATTEMPTS);
  const trace: SelfCheckAttempt[] = [];
  let ir = text.replace(/\r\n/g, "\n");
  if (!ir.endsWith("\n")) ir = `${ir}\n`;
  const first = snapshotAttempt(1, "inspect", ir);
  trace.push(first);
  const originalIssues = first.issues;

  if (!first.passed && repair) {
    let attempt = 1;
    while (attempt < maxAttempts && !trace[trace.length - 1].passed) {
      attempt += 1;
      const repaired = repairSieve(ir);
      ir = repaired.ir.endsWith("\n") ? repaired.ir : `${repaired.ir}\n`;
      trace.push(snapshotAttempt(attempt, "deterministic_repair", ir));
    }
  }

  return { ir, report: reportFromTrace(ir, trace, originalIssues) };
}

export async function runModelSelfCheck(opts: {
  initialIr: string;
  retry: (args: {
    previousIr: string;
    diagnostics: string;
    attempt: number;
    report: SelfCheckReport;
  }) => Promise<string>;
  maxAttempts?: number;
  fallbackRepair?: boolean;
}): Promise<{ ir: string; report: SelfCheckReport }> {
  const maxAttempts = Math.min(opts.maxAttempts ?? MAX_SELF_CHECK_ATTEMPTS, MAX_SELF_CHECK_ATTEMPTS);
  const trace: SelfCheckAttempt[] = [];
  let ir = normalizeIr(opts.initialIr);
  const first = snapshotAttempt(1, "inspect", ir);
  trace.push(first);
  const originalIssues = first.issues;

  let attempt = 1;
  while (!trace[trace.length - 1].passed && attempt < maxAttempts) {
    attempt += 1;
    const current = reportFromTrace(ir, trace, originalIssues);
    const next = await opts.retry({
      previousIr: ir,
      diagnostics: formatSelfCheckDiagnostics(current),
      attempt,
      report: current,
    });
    ir = normalizeIr(next);
    trace.push(snapshotAttempt(attempt, "model_retry", ir));
  }

  if (!trace[trace.length - 1].passed && opts.fallbackRepair !== false) {
    const repaired = repairSieve(ir);
    ir = repaired.ir.endsWith("\n") ? repaired.ir : `${repaired.ir}\n`;
    trace.push(snapshotAttempt(trace.length + 1, "deterministic_repair", ir));
  }

  return { ir, report: reportFromTrace(ir, trace, originalIssues) };
}
