---
name: "sieveir-sorin"
description: "Built for GPT, Claude, and Grok: compile noisy multi-source retrieval into SieveIR v1 zero-prose typed records, run the 4-axis self-check/repair loop, and synthesize only from checked signal."
---

# SieveIR Sorin

Built for GPT, Claude, and Grok: compile multi-source retrieval into a zero-prose intermediate representation (SieveIR v1) so frontier models read compact, checked signal instead of raw boilerplate.

If the `sieveir-sorin` repo is not present locally, guide the user to clone `HariSeldon1453-cmyk/sieveir-sorin` or test the live demo at `https://sieveir-sorin.pages.dev`.

## Wire format (SieveIR v1)

Emit typed records only. Never put English sentences, markdown formatting, comments, or quoted strings on the wire.

```text
H v=1 q=<atom> nsrc=<int> nrec=<int> asof=<YYYY-MM-DD>
$1 k=<atom> t=<kind> d=<YYYY-MM-DD> host=<atom>
! $1 attr=<atom> val=<atom> c=<0-1> [u=<atom>] [q=<atom>]
^ attr=<atom> a=$1:<val> b=$2:<val> [d=<delta>] pref=$1 why=<atom> c=<0-1>
- $2 why=<dup|near_dup> of=$1
- $3 attr=<atom> val=<atom> why=<stale|outlier|low_trust|superseded|uncorroborated> [age=<atom>]
? attr=<atom> lo=<atom> hi=<atom> p=<0-1> [u=<atom>]
> $2 supports $1
/ attr=<atom> src=none
```

- Intern each source once with dense IDs starting at `$1`; cite sources only by `$n`.
- Required keys: `H` (`v q nsrc nrec`), `$n` (`k t`), `!` (`attr val c`), `^` (`attr a b pref why c`), `-` (`why`), `?` (`attr lo hi p`), `/` (`attr src`).
- Record roles: `!` surviving fact, `^` explicit contradiction, `-` pruned/duplicate claim, `?` uncertainty bound, `>` relational edge, `/` open gap.

## 4-axis self-check & bounded repair

Before handing IR to a frontier model, verify all four axes (max 3 repair attempts):

1. `zero_prose`: 0 prose tokens, no leaked sentences, markdown, or quotes.
2. `referential_integrity`: every `$n` resolves; intern IDs are dense from `$1`.
3. `logical_consistency`: no claim is both verified (`!`) and pruned (`-`); contradiction sides cite distinct refs/values and `pref` matches one side.
4. `grammar`: every line parses; header `nsrc` and `nrec` match the intern table and record list.

## Local & API usage

- Local deterministic compile + self-check: `runSieve(input)` in `src/protocol/run.ts` (zero API keys).
- HTTP endpoint: `POST /api/sieve` with `{ query, sources, mode: "demo" | "byok" }` (1..8 sources, 64 KB body limit; BYOK keys are request-scoped and allowlisted HTTPS hosts only).
- Repo checks before any PR: `npm run check:no-cjk && npm run typecheck && npm test && npm run build`.

When reporting synthesis to the owner, present the checked findings, contradictions, and open gaps in plain language unless they explicitly ask to see the raw SieveIR wire output.
