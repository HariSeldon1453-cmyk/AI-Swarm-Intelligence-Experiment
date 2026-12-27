import { describe, expect, it } from "vitest";
import { sanitizeSources } from "../src/app/api/sieve/request";
import { INTERN_KINDS, SOURCE_KINDS } from "@/protocol/grammar";
import { runDeterministicSelfCheck, runModelSelfCheck } from "@/protocol/loop";
import { parseSieve } from "@/protocol/parser";
import { CHEAP_SYSTEM, cheapRepairPrompt } from "@/protocol/prompts";
import { repairSieve } from "@/protocol/repair";
import { inspectSieve } from "@/protocol/selfcheck";
import { validateSieve } from "@/protocol/validator";

const DRIFTED = `H v=1 q=ach_limit_retail_verified nsrc=2 nrec=2 asof=2026-12-01
$1 k=policy t=pdf d=2026-09-15 host=policy.northline.example
$2 k=faq t=text d=2026-10-02 host=northline.example
! $1 attr=ach_limit val=25000 c=1 u=USD
! $2 attr=ach_limit val=25000 c=1 u=USD
`;

const EMPTY = `H v=1 q=ach_limit_retail_verified nsrc=0 nrec=0 asof=2026-12-01
`;

const VALID_SOURCE = {
  kind: "docs",
  title: "Reference",
  url: "https://docs.example.test/policy",
  date: "2026-10-31",
  text: "Source text",
};

describe("invalid intern kinds are not silently erased", () => {
  it("keeps intern rows with unknown t= values and reports E_KIND", () => {
    const parsed = parseSieve(DRIFTED);
    expect(parsed.ok).toBe(false);
    expect(parsed.document?.interns).toHaveLength(2);
    expect(parsed.document?.interns.map((x) => x.t)).toEqual(["pdf", "text"]);
    expect(parsed.document?.records).toHaveLength(2);
    expect(parsed.issues.some((i) => i.code === "E_KIND" && i.message.includes("'pdf'"))).toBe(true);
    expect(parsed.issues.some((i) => i.code === "E_KIND" && i.message.includes("'text'"))).toBe(true);
    expect(parsed.issues.some((i) => i.code === "E_UNDEF")).toBe(false);
  });

  it("does not repair drifted kinds into an accepted empty wire", () => {
    const repaired = repairSieve(DRIFTED);
    expect(repaired.ir).toContain("t=pdf");
    expect(repaired.ir).toContain("t=text");
    expect(repaired.ir).not.toMatch(/nsrc=0 nrec=0/);
    expect(inspectSieve(repaired.ir).passed).toBe(false);
    expect(inspectSieve(repaired.ir).issues.some((i) => i.code === "E_KIND")).toBe(true);

    const checked = runDeterministicSelfCheck(DRIFTED, { repair: true });
    expect(checked.report.passed).toBe(false);
    expect(checked.ir).not.toMatch(/nsrc=0 nrec=0/);
  });

  it("does not accept a model-retry collapse after drifted intern kinds", async () => {
    const { ir, report } = await runModelSelfCheck({
      initialIr: DRIFTED,
      fallbackRepair: true,
      retry: async () => DRIFTED,
    });
    expect(report.passed).toBe(false);
    expect(ir).not.toMatch(/nsrc=0 nrec=0/);
    expect(report.remainingIssues.some((i) => i.code === "E_KIND")).toBe(true);
  });
});

describe("prompt and schema share SOURCE_KINDS", () => {
  it("lists every canonical intern kind in the cheap-layer prompts", () => {
    for (const kind of INTERN_KINDS) {
      expect(CHEAP_SYSTEM).toContain(kind);
    }
    expect(CHEAP_SYSTEM).not.toContain("t=<kind>");
    const repair = cheapRepairPrompt("q", DRIFTED, "E_KIND unknown intern type 'pdf'");
    for (const kind of SOURCE_KINDS) {
      expect(repair).toContain(kind);
    }
  });

  it("accepts request source kinds from the same SOURCE_KINDS list", () => {
    for (const kind of SOURCE_KINDS) {
      expect(sanitizeSources([{ ...VALID_SOURCE, kind }])).toHaveLength(1);
    }
    expect(sanitizeSources([{ ...VALID_SOURCE, kind: "pdf" }])).toBeNull();
    expect(sanitizeSources([{ ...VALID_SOURCE, kind: "text" }])).toBeNull();
    expect(sanitizeSources([{ ...VALID_SOURCE, kind: "html" }])).toBeNull();
  });
});

describe("empty-wire collapse is rejected", () => {
  it("rejects a header-only nsrc=0 nrec=0 document", () => {
    const parsed = parseSieve(EMPTY);
    expect(parsed.ok).toBe(false);
    expect(parsed.issues.some((i) => i.code === "E_EMPTY")).toBe(true);

    const validation = validateSieve(EMPTY);
    expect(validation.ok).toBe(false);
    expect(validation.issues.some((i) => i.code === "E_EMPTY")).toBe(true);

    const snap = inspectSieve(EMPTY);
    expect(snap.passed).toBe(false);
    expect(snap.issues.some((i) => i.code === "E_EMPTY")).toBe(true);
  });

  it("does not treat a repaired hollow wire as a successful compile", () => {
    const unbound = `H v=1 q=demo nsrc=1 nrec=1
$1 k=policy t=pdf|html|text d=2026-09-15
! $1 attr=ach_limit val=25000 c=1
`;
    const parsed = parseSieve(unbound);
    expect(parsed.ok).toBe(false);
    expect(parsed.document?.interns).toHaveLength(0);

    const repaired = repairSieve(unbound);
    expect(repaired.ir).toContain("$1 k=policy t=pdf|html|text");
    expect(repaired.ir).not.toMatch(/nsrc=0 nrec=0/);

    const checked = runDeterministicSelfCheck(unbound, { repair: true });
    expect(checked.report.passed).toBe(false);
    expect(validateSieve(EMPTY).ok).toBe(false);
  });
});
