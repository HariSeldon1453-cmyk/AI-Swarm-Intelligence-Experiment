# SieveIR v1

SieveIR is a zero-prose intermediate representation. A cheap model, or the deterministic demo compiler, emits it. A frontier model reads it. Humans may decode it with a sidecar; the wire format itself never carries English sentences.

## Information-theoretic constraint

A frontier context window is a scarce channel. Raw retrieval spends that channel on titles, URLs, boilerplate, and repeated entity names. A prose summary spends it on function words. SieveIR spends it on typed records.

The cheap layer is allowed to search, compare, and discard. It is not allowed to write prose. Every token on the wire must be a header field, an intern binding, or a typed record.

Pareto objective, in order:

1. Zero prose tokens.
2. Preserve gold facts and explicit contradictions.
3. Drop stale, duplicate, outlier, and low-trust claims.
4. Minimize cl100k tokens.

## Document shape

```
H v=1 q=<atom> nsrc=<int> nrec=<int> asof=<YYYY-MM-DD>
$1 k=<atom> t=<kind> d=<YYYY-MM-DD> host=<atom>
$2 k=<atom> t=<kind> d=<YYYY-MM-DD> host=<atom>
! $1 attr=<atom> val=<atom> c=<0-1> [u=<atom>] [q=<atom>]
^ attr=<atom> a=$1:<val> b=$2:<val> [d=<delta>] pref=$1 why=<atom> c=<0-1>
- $2 why=<dup|near_dup> of=$1
- $3 attr=<atom> val=<atom> why=<stale|outlier|low_trust|superseded|uncorroborated> [age=<atom>]
? attr=<atom> lo=<atom> hi=<atom> p=<0-1> [u=<atom>]
> $2 supports $1
/ attr=<atom> src=none
```

Intern ids are dense and start at `$1`. Records may only cite defined refs. Repeated URLs and titles never reappear; later lines use `$n`.

## Grammar

```
document  := header intern* record*
header    := "H" pair+
intern    := "$" nat pair+
record    := fact | contra | prune | bound | edge | gap
fact      := "!" ref pair+
contra    := "^" pair+
prune     := "-" ref pair+
bound     := "?" pair+
edge      := ">" ref rel ref pair*
gap       := "/" pair+
pair      := key "=" value
key       := [a-z][a-z0-9_]*
value     := ref | number | atom | "$" nat ":" atom
atom      := [A-Za-z0-9_.:/+%-]+
rel       := supports | contradicts | supersedes | cites | duplicates | near_dup
kind      := filing | transcript | docs | changelog | news | issue | forum | blog | social | handbook | rag | other | entity | query
```

Required keys:

| Record | Required |
| --- | --- |
| `H` | `v q nsrc nrec` |
| `$n` | `k t` |
| `!` | `attr val c` |
| `^` | `attr a b pref why c` |
| `-` | `why` |
| `?` | `attr lo hi p` |
| `/` | `attr src` |

## Zero-prose rules

The validator rejects a document when any of the following hold:

- A line does not match the grammar.
- A natural-language sentence is present.
- Markdown headings, emphasis, fences, links, or prose list markers are present.
- Quoted strings are present.
- Two or more English function words appear as free tokens (`the`, `was`, `according`, …).
- A ref is undefined, or intern ids are not dense.

`0 prose tokens` means the prose detector found no leaking line.

## Self-check

Every compiled payload is inspected on four axes:

1. Zero-prose enforcement: prose token count is 0 and no sentence leaks.
2. Referential integrity: every `$n` source or entity reference resolves to an interned entry.
3. Logical consistency: no fact is simultaneously verified and pruned; contradiction pairs cite valid, distinct claims or sources.
4. Grammar and structural validity: every line parses under this spec, and header counts match the intern table and record list.

A bounded repair loop runs for at most 3 attempts. The local compiler uses a deterministic repair pass that strips leaked prose, drops dangling refs, and resolves prune/fact collisions. BYOK mode feeds the structured diagnostics back to the cheap model so it can re-emit valid SieveIR. The audit trace records `passed`, `attempts`, `checks`, `repairedIssues`, and `remainingIssues`.

## Record meanings

- `!` surviving fact, with source ref and confidence.
- `^` explicit contradiction: both sides, preferred ref, reason, optional delta.
- `-` pruned claim or a fully duplicated source.
- `?` uncertainty interval and coverage probability. Omitted when `lo=hi`.
- `>` relational edge. Used for corroboration that is not already obvious from a prune line.
- `/` open gap: the query asked for an attribute no surviving source closed.

## Why this is cheaper for the frontier model

The intern table pays for a source once. Facts, conflicts, and discards then cost a handful of tokens each. The frontier model does not re-read six versions of the same revenue sentence, and it does not have to discover the contradiction unaided.

The demo compiler is deterministic and needs no API key. The same grammar is the contract for a real cheap model behind `/api/sieve`.
