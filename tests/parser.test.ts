import { describe, expect, it } from "vitest";
import { parseSieve } from "@/protocol/parser";

const VALID = `H v=1 q=acme.q3.rev nsrc=2 nrec=3 asof=2026-10-31
$1 k=acme.10q t=filing d=2026-10-28 host=www.sec.gov
$2 k=reuters.q3 t=news d=2026-10-29 host=www.reuters.com
! $1 attr=rev val=4.21e9 c=0.99 u=usd
^ attr=rev a=$1:4.21e9 b=$2:4.2e9 d=+1e7 pref=$1 why=filing_gt_news c=0.9
- $2 why=near_dup of=$1
`;

describe("parseSieve", () => {
  it("parses a valid document", () => {
    const r = parseSieve(VALID);
    expect(r.ok).toBe(true);
    expect(r.document?.header.q).toBe("acme.q3.rev");
    expect(r.document?.interns).toHaveLength(2);
    expect(r.document?.records.map((x) => x.type)).toEqual(["fact", "contra", "prune"]);
  });

  it("rejects a missing header", () => {
    const r = parseSieve("! $1 attr=rev val=1 c=0.9\n");
    expect(r.ok).toBe(false);
    expect(r.issues.some((i) => i.code === "E_HEADER")).toBe(true);
  });

  it("rejects undefined intern refs", () => {
    const r = parseSieve(`H v=1 q=demo nsrc=1 nrec=1
$1 k=a t=filing d=2026-01-01
! $2 attr=rev val=1 c=0.9
`);
    expect(r.ok).toBe(false);
    expect(r.issues.some((i) => i.code === "E_UNDEF")).toBe(true);
  });

  it("rejects unknown sigils", () => {
    const r = parseSieve(`H v=1 q=demo nsrc=1 nrec=1
$1 k=a t=docs d=2026-01-01
* $1 attr=x val=1
`);
    expect(r.ok).toBe(false);
    expect(r.issues.some((i) => i.code === "E_SIGIL")).toBe(true);
  });

  it("parses bounds, edges, and gaps", () => {
    const r = parseSieve(`H v=1 q=demo nsrc=2 nrec=3
$1 k=a t=filing d=2026-01-01
$2 k=b t=news d=2026-01-02
? attr=rev lo=4.2e9 hi=4.21e9 p=0.9 u=usd
> $2 supports $1
/ attr=guide_q4 src=none
`);
    expect(r.ok).toBe(true);
    expect(r.document?.records.map((x) => x.type)).toEqual(["bound", "edge", "gap"]);
  });
});
