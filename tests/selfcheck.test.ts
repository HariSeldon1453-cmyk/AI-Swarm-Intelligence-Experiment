import { describe, expect, it } from "vitest";
import { runDeterministicSelfCheck, runModelSelfCheck, MAX_SELF_CHECK_ATTEMPTS } from "@/protocol/loop";
import { repairSieve } from "@/protocol/repair";
import { runSieve } from "@/protocol/run";
import { inspectSieve } from "@/protocol/selfcheck";
import { SCENARIOS } from "@/scenarios";
import { earningsScenario } from "@/scenarios/earnings";

const VALID = `H v=1 q=acme.q3.rev nsrc=2 nrec=3 asof=2026-10-31
$1 k=acme.10q t=filing d=2026-10-28 host=www.sec.gov
$2 k=reuters.q3 t=news d=2026-10-29 host=www.reuters.com
! $1 attr=rev val=4.21e9 c=0.99 u=usd
^ attr=rev a=$1:4.21e9 b=$2:4.2e9 d=+1e7 pref=$1 why=filing_gt_news c=0.9
- $2 why=near_dup of=$1
`;

describe("inspectSieve", () => {
  it("passes every axis on valid zero-prose IR", () => {
    const snap = inspectSieve(VALID);
    expect(snap.passed).toBe(true);
    expect(snap.checks.map((c) => c.id)).toEqual([
      "zero_prose",
      "referential_integrity",
      "logical_consistency",
      "grammar",
    ]);
    expect(snap.checks.every((c) => c.passed)).toBe(true);
    expect(snap.issues).toHaveLength(0);
  });

  it("fails zero-prose when a sentence leaks", () => {
    const snap = inspectSieve(`${VALID}The filing says revenue was 4.21 billion.\n`);
    expect(snap.passed).toBe(false);
    const axis = snap.checks.find((c) => c.id === "zero_prose");
    expect(axis?.passed).toBe(false);
    expect(axis?.issues.some((i) => i.code.startsWith("P_") || i.code === "C_PROSE_TOKENS")).toBe(true);
  });

  it("fails referential integrity on a dangling $n ref", () => {
    const snap = inspectSieve(`${VALID}! $99 attr=rev val=1 c=0.5\n`);
    expect(snap.passed).toBe(false);
    const axis = snap.checks.find((c) => c.id === "referential_integrity");
    expect(axis?.passed).toBe(false);
    expect(axis?.issues.some((i) => i.code === "E_UNDEF" && i.message.includes("$99"))).toBe(true);
  });

  it("fails logical consistency when a fact is also pruned", () => {
    const snap = inspectSieve(`${VALID}- $1 attr=rev val=4.21e9 why=stale\n`);
    expect(snap.passed).toBe(false);
    const axis = snap.checks.find((c) => c.id === "logical_consistency");
    expect(axis?.passed).toBe(false);
    expect(axis?.issues.some((i) => i.code === "C_FACT_PRUNE")).toBe(true);
  });

  it("fails logical consistency when contradiction sides share a source", () => {
    const bad = `H v=1 q=demo nsrc=1 nrec=1
$1 k=a t=filing d=2026-01-01
^ attr=rev a=$1:4.21e9 b=$1:5e9 pref=$1 why=rank c=0.9
`;
    const snap = inspectSieve(bad);
    expect(snap.checks.find((c) => c.id === "logical_consistency")?.passed).toBe(false);
    expect(snap.issues.some((i) => i.code === "C_CONTRA_SAME")).toBe(true);
  });

  it("fails logical consistency when pref is not a contradiction side", () => {
    const bad = `H v=1 q=demo nsrc=2 nrec=1
$1 k=a t=filing d=2026-01-01
$2 k=b t=news d=2026-01-02
^ attr=rev a=$1:4.21e9 b=$2:5e9 pref=$3 why=rank c=0.9
`;
    const snap = inspectSieve(bad);
    expect(snap.issues.some((i) => i.code === "C_CONTRA_PREF" || i.code === "C_CONTRA_REF")).toBe(true);
  });

  it("fails grammar on an unknown sigil", () => {
    const snap = inspectSieve(`${VALID}* $1 attr=x val=1\n`);
    expect(snap.checks.find((c) => c.id === "grammar")?.passed).toBe(false);
    expect(snap.issues.some((i) => i.code === "E_SIGIL")).toBe(true);
  });

  it("fails grammar when header counts do not match", () => {
    const bad = VALID.replace("nrec=3", "nrec=9");
    const snap = inspectSieve(bad);
    expect(snap.checks.find((c) => c.id === "grammar")?.passed).toBe(false);
    expect(snap.issues.some((i) => i.code === "E_NREC")).toBe(true);
  });

  it("passes compiled scenario payloads", () => {
    for (const scenario of SCENARIOS) {
      const result = runSieve(scenario.input);
      expect(result.selfCheck.passed).toBe(true);
      expect(result.selfCheck.attempts).toBe(1);
      expect(result.selfCheck.remainingIssues).toHaveLength(0);
      expect(inspectSieve(result.ir).passed).toBe(true);
    }
  });
});

describe("repairSieve", () => {
  it("strips leaked prose and markdown fences", () => {
    const leaked = "```sieve\n" + VALID + "The filing says revenue was 4.21 billion.\n```\n";
    const repaired = repairSieve(leaked);
    const snap = inspectSieve(repaired.ir);
    expect(snap.passed).toBe(true);
    expect(repaired.ir.includes("The filing")).toBe(false);
    expect(repaired.ir.includes("```")).toBe(false);
  });

  it("drops dangling refs", () => {
    const repaired = repairSieve(`${VALID}! $99 attr=rev val=1 c=0.5\n`);
    const snap = inspectSieve(repaired.ir);
    expect(snap.passed).toBe(true);
    expect(repaired.ir.includes("$99")).toBe(false);
  });

  it("resolves prune/fact collisions by dropping the colliding prune", () => {
    const repaired = repairSieve(`${VALID}- $1 attr=rev val=4.21e9 why=stale\n`);
    const snap = inspectSieve(repaired.ir);
    expect(snap.passed).toBe(true);
    expect(repaired.ir.includes("- $1 attr=rev val=4.21e9 why=stale")).toBe(false);
    expect(repaired.ir.includes("! $1 attr=rev val=4.21e9")).toBe(true);
  });

  it("rewrites header counts after dropping bad records", () => {
    const repaired = repairSieve(`${VALID}! $99 attr=eps val=9 c=0.1\n`);
    expect(repaired.ir).toMatch(/nrec=3/);
    expect(inspectSieve(repaired.ir).passed).toBe(true);
  });
});

describe("deterministic self-check loop", () => {
  it("records a passing inspect with no repair", () => {
    const { ir, report } = runDeterministicSelfCheck(VALID);
    expect(ir).toBe(VALID);
    expect(report.passed).toBe(true);
    expect(report.attempts).toBe(1);
    expect(report.repairedIssues).toHaveLength(0);
    expect(report.trace[0]?.action).toBe("inspect");
  });

  it("repairs injected prose in the sandbox loop", () => {
    const leaked = `${VALID}The filing says revenue was 4.21 billion dollars.\n`;
    const { ir, report } = runDeterministicSelfCheck(leaked, { repair: true });
    expect(report.passed).toBe(true);
    expect(report.attempts).toBeGreaterThan(1);
    expect(report.attempts).toBeLessThanOrEqual(MAX_SELF_CHECK_ATTEMPTS);
    expect(report.repairedIssues.length).toBeGreaterThan(0);
    expect(report.remainingIssues).toHaveLength(0);
    expect(inspectSieve(ir).passed).toBe(true);
    expect(report.trace.some((t) => t.action === "deterministic_repair")).toBe(true);
  });

  it("does not repair when repair is disabled", () => {
    const leaked = `${VALID}The filing says revenue was 4.21 billion dollars.\n`;
    const { report } = runDeterministicSelfCheck(leaked, { repair: false });
    expect(report.passed).toBe(false);
    expect(report.attempts).toBe(1);
    expect(report.remainingIssues.length).toBeGreaterThan(0);
  });

  it("stays within the attempt bound", () => {
    const { report } = runDeterministicSelfCheck("not sieve ir at all\n", {
      repair: true,
      maxAttempts: 99,
    });
    expect(report.attempts).toBeLessThanOrEqual(MAX_SELF_CHECK_ATTEMPTS);
  });
});

describe("model self-check retry loop", () => {
  it("retries with diagnostics and accepts a later valid emission", async () => {
    const leaked = `${VALID}The filing says revenue was 4.21 billion dollars.\n`;
    const calls: string[] = [];
    const { ir, report } = await runModelSelfCheck({
      initialIr: leaked,
      fallbackRepair: false,
      retry: async ({ diagnostics, previousIr }) => {
        calls.push(diagnostics);
        expect(previousIr).toContain("The filing");
        expect(diagnostics).toContain("zero_prose=fail");
        return VALID;
      },
    });
    expect(calls).toHaveLength(1);
    expect(report.passed).toBe(true);
    expect(report.attempts).toBe(2);
    expect(report.trace[1]?.action).toBe("model_retry");
    expect(inspectSieve(ir).passed).toBe(true);
  });

  it("stops retrying at the attempt bound", async () => {
    let retries = 0;
    const leaked = `${VALID}The filing says revenue was 4.21 billion dollars.\n`;
    const { report } = await runModelSelfCheck({
      initialIr: leaked,
      maxAttempts: 99,
      fallbackRepair: false,
      retry: async () => {
        retries += 1;
        return leaked;
      },
    });
    expect(retries).toBe(MAX_SELF_CHECK_ATTEMPTS - 1);
    expect(report.attempts).toBe(MAX_SELF_CHECK_ATTEMPTS);
    expect(report.passed).toBe(false);
    expect(report.remainingIssues.length).toBeGreaterThan(0);
  });

  it("applies deterministic repair after model retries fail", async () => {
    const leaked = `${VALID}The filing says revenue was 4.21 billion dollars.\n`;
    const { ir, report } = await runModelSelfCheck({
      initialIr: leaked,
      fallbackRepair: true,
      retry: async () => leaked,
    });
    expect(report.passed).toBe(true);
    expect(report.trace.some((t) => t.action === "deterministic_repair")).toBe(true);
    expect(inspectSieve(ir).passed).toBe(true);
  });
});

describe("runSieve selfCheck field", () => {
  it("attaches a structured audit trace to demo compiles", () => {
    const result = runSieve(earningsScenario);
    expect(result.selfCheck.passed).toBe(true);
    expect(result.selfCheck.checks).toHaveLength(4);
    expect(result.selfCheck.trace.length).toBe(result.selfCheck.attempts);
    expect(result.validation.ok).toBe(true);
  });
});
