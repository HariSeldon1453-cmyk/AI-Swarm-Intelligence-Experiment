import { describe, expect, it } from "vitest";
import { validateSieve } from "@/protocol/validator";

const VALID = `H v=1 q=acme.q3.rev nsrc=1 nrec=1
$1 k=acme.10q t=filing d=2026-10-28 host=www.sec.gov
! $1 attr=rev val=4.21e9 c=0.99 u=usd
`;

describe("validateSieve", () => {
  it("accepts zero-prose IR", () => {
    const v = validateSieve(VALID);
    expect(v.ok).toBe(true);
    expect(v.zeroProse).toBe(true);
    expect(v.proseTokens).toBe(0);
    expect(v.zeroProseScore).toBe(1);
  });

  it("flags an injected English sentence", () => {
    const v = validateSieve(`${VALID}The filing says revenue was 4.21 billion.\n`);
    expect(v.ok).toBe(false);
    expect(v.zeroProse).toBe(false);
    expect(v.issues.some((i) => i.code.startsWith("P_"))).toBe(true);
    expect(v.proseTokens).toBeGreaterThan(0);
  });

  it("flags markdown fluff", () => {
    const v = validateSieve(`${VALID}## Summary\n**revenue** is up\n`);
    expect(v.ok).toBe(false);
    expect(v.issues.some((i) => i.code === "P_MD" || i.code.startsWith("P_"))).toBe(true);
  });

  it("flags quoted prose strings", () => {
    const v = validateSieve(`${VALID}! $1 attr=note val="revenue was strong" c=0.5\n`);
    expect(v.zeroProse).toBe(false);
  });

  it("does not treat prune or edge sigils as markdown", () => {
    const v = validateSieve(`H v=1 q=demo nsrc=2 nrec=2
$1 k=a t=filing d=2026-01-01
$2 k=b t=news d=2026-01-02
- $2 why=dup of=$1
> $2 supports $1
`);
    expect(v.ok).toBe(true);
    expect(v.zeroProse).toBe(true);
  });
});
