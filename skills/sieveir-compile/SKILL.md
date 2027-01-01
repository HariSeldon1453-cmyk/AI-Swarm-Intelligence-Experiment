---
name: "sieveir-compile"
description: "Compress multi-source search results into compact typed SieveIR records (facts, contradictions, prunes, bounds, gaps) for LLM API pipelines."
---

# SieveIR compile

Compile noisy multi-source search results into SieveIR v1: a compact, typed, zero-prose intermediate representation for LLM API pipelines.

If the `sieveir-sorin` repo is not present locally, clone `HariSeldon1453-cmyk/sieveir-sorin` or try `https://sieveir-sorin.pages.dev`.

## Wire format (SieveIR v1)

Emit typed records only. Do not put English sentences, markdown, comments, or quoted strings on the wire.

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

## Interning and required keys

- Intern each source once with dense IDs starting at `$1`. Later lines cite sources only by `$n`.
- Required keys: `H` (`v q nsrc nrec`), `$n` (`k t`), `!` (`attr val c`), `^` (`attr a b pref why c`), `-` (`why`), `?` (`attr lo hi p`), `/` (`attr src`).
- Header `nsrc` counts intern entries whose `t` is not `entity` or `query`. Header `nrec` counts records.

## Record roles

- `H`: document header (version, query atom, source count, record count).
- `$n`: interned source.
- `!`: surviving fact, with source ref and confidence.
- `^`: explicit contradiction, with both sides, preferred ref, and reason.
- `-`: pruned claim, or a fully duplicated source.
- `?`: uncertainty bound (`lo`, `hi`, coverage `p`).
- `>`: relational edge, such as corroboration.
- `/`: open gap when no surviving source closed a requested attribute.

## Zero-prose constraint

Every token on the wire must be a header field, an intern binding, or a typed record. The validator rejects natural-language sentences, markdown, and quoted strings. `0` prose tokens means the prose detector found no leaking line.
