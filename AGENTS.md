# AGENTS.md

Machine-oriented repository guide. Human overview: [INTRO.md](INTRO.md). Full grammar: [SPEC.md](SPEC.md).

## Summary

SieveIR is a TypeScript/Next.js prototype that compiles noisy multi-source retrieval into a zero-prose intermediate representation, self-checks that IR, and synthesizes from the checked signal.

Core thesis: frontier context is a constrained channel. The cheap layer may extract, compare, and prune. It must not write prose. Typed records carry interned sources, facts, contradictions, prunes, bounds, relations, and gaps. A bounded self-check/repair loop makes format and consistency failures observable.

Package: `sieveir` `0.1.0`. License: MIT. Demo: zero API keys. Protocol version: `SIEVE_VERSION = 1`.

## Repository map

| Path | Role |
| --- | --- |
| `INTRO.md` | Human introduction |
| `AGENTS.md` | This file |
| `README.md` | Overview, fixture metrics, quickstart, API notes |
| `SPEC.md` | SieveIR v1 grammar and self-check contract |
| `LICENSE` | MIT |
| `package.json` | Scripts: `dev`, `build`, `start`, `test`, `check:no-cjk`, `typecheck`, `bench` |
| `tsconfig.json` | Strict TS; `@/*` maps to `./src/*` |
| `vitest.config.ts` | Tests in `tests/**/*.test.ts` |
| `scripts/check-no-cjk.mjs` | Scans git-tracked text for CJK / fullwidth / CJK punctuation |
| `.github/workflows/ci.yml` | `npm ci`, `check:no-cjk`, `typecheck`, `test`, `build` on Node 22 |
| `src/protocol/` | Parser, validator, compiler, self-check, repair, metrics, prompts |
| `src/protocol/run.ts` | `runSieve` demo entrypoint |
| `src/protocol/index.ts` | Protocol re-exports |
| `src/protocol/grammar.ts` | Sigils, kinds, regexes, required keys, prose stopwords |
| `src/protocol/types.ts` | Wire and result types, including `SieveResult` and `SelfCheckReport` |
| `src/protocol/loop.ts` | `MAX_SELF_CHECK_ATTEMPTS = 3`; deterministic and model self-check |
| `src/protocol/selfcheck.ts` | Four axes: `zero_prose`, `referential_integrity`, `logical_consistency`, `grammar` |
| `src/protocol/repair.ts` | Deterministic repair: strip leaked prose, drop dangling refs, resolve prune/fact collisions |
| `src/scenarios/` | Four zero-key fixtures: `earnings`, `sdk`, `rag`, `science` |
| `src/app/page.tsx` | Demo UI (`DemoApp`) |
| `src/app/research/page.tsx` | Research overview at `/research` |
| `src/app/api/sieve/route.ts` | `GET`/`POST` `/api/sieve` |
| `src/app/api/sieve/request.ts` | Body limit, source sanitizer, client IP / proxy hops |
| `src/components/DemoApp.tsx` | Three-pane demo, inject/repair sandbox, optional BYOK |
| `src/components/DemoIntro.tsx` | Static screenshot preview |
| `public/sieveir-demo.png` | Viewport screenshot |
| `public/sieveir-demo-full.png` | Full-page screenshot |
| `docs/cybernetic-brief.md` | Cybernetic framing, evidence limits |
| `docs/releases/v0.1.0.md` | Unpublished release-copy draft |
| `tests/` | Deterministic fixture and protocol tests |

Dev server: `npm run dev` -> `next dev --port 43123`. Production: `npm run start` -> `next start --port 43123`.

## Wire format and protocol invariants

Document shape (`SPEC.md`):

```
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

Sigils (`src/protocol/grammar.ts`): `H` `$` `!` `^` `-` `?` `>` `/`.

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

Kinds: `filing transcript docs changelog news issue forum blog social handbook rag other`. Intern `t` may also be `entity` or `query`. Relations: `supports contradicts supersedes cites duplicates near_dup`.

Invariants:

- Intern ids are dense and start at `$1`. Records may only cite defined refs.
- Header `nsrc` counts intern entries whose `t` is not `entity` or `query`. Header `nrec` counts records.
- Wire tokens are header fields, intern bindings, or typed records. English sentences, markdown fluff, and quoted strings are rejected.
- `0` prose tokens means the prose detector found no leaking line.
- Cheap-layer prompts (`CHEAP_SYSTEM`) require SieveIR only: zero prose, zero markdown, zero comments.

Self-check axes (`SELF_CHECK_AXES`):

1. `zero_prose`: prose token count is 0 and no sentence leaks.
2. `referential_integrity`: every `$n` resolves; intern ids dense from `$1`.
3. `logical_consistency`: no fact is simultaneously verified and pruned; contradiction sides cite distinct refs and values; `pref` is one of the two sides.
4. `grammar`: every line parses; header counts match intern table and record list.

Bounded loop: `MAX_SELF_CHECK_ATTEMPTS = 3`.

- Demo / local: `runSieve` -> `compileSieve` -> `runDeterministicSelfCheck({ repair: true })`.
- BYOK: `runModelSelfCheck` feeds diagnostics back to the cheap model, then optional deterministic repair. If still failing, `/api/sieve` falls back to demo IR (`cheapFallback: true`).
- Audit trace fields: `passed`, `attempts`, `checks`, `repairedIssues`, `remainingIssues`, `trace`. Actions: `inspect`, `model_retry`, `deterministic_repair`, `demo_fallback`.

TypeScript entrypoints:

- `runSieve(input: QueryInput): SieveResult` in `src/protocol/run.ts`
- `parseSieve`, `validateSieve`, `compileSieve`, `computeMetrics`, `synthesizeFromIr`
- `inspectSieve`, `runDeterministicSelfCheck`, `runModelSelfCheck`, `repairSieve`
- `decodeLine` for human sidecar decoding; wire format stays machine-facing

Verified Earnings conflict compile (`runSieve(earningsScenario)`):

```
H v=1 q=acme.q3.rev nsrc=6 nrec=21 asof=2026-10-31
$1 k=acme.10q t=filing d=2026-10-28 host=www.sec.gov
! $1 attr=rev val=4.21e9 c=0.99 u=usd
^ attr=rev a=$1:4.21e9 b=$5:5e9 d=-7.9e8 pref=$1 why=filing_gt_social c=0.99
- $4 attr=rev val=3.8e9 why=stale age=655d
> $2 supports $1
```

This fixture currently emits `nrec=21` and a `guide_q4` fact with `val=none`. Treat live compiler output as authoritative over abbreviated README sketches.

## API contract (`/api/sieve`)

Runtime: Node.js. Rate limit: 20 requests / 60s per client bucket. Default bucket is `shared-untrusted-proxy` unless `SIEVE_TRUSTED_PROXY_HOPS` is a non-negative integer and `X-Forwarded-For` is a valid IP chain.

### `GET /api/sieve`

```json
{
  "name": "SieveIR",
  "version": 1,
  "wire": "zero-prose",
  "modes": ["demo", "byok"],
  "endpoints": ["api.openai.com", "api.groq.com", "openrouter.ai", "api.together.xyz", "api.fireworks.ai", "api.deepseek.com", "api.mistral.ai", "generativelanguage.googleapis.com"],
  "selfCheck": {
    "axes": ["zero_prose", "referential_integrity", "logical_consistency", "grammar"],
    "maxAttempts": 3
  }
}
```

`endpoints` order follows the `ALLOWED_HOSTS` set insertion order in `route.ts`.

### `POST /api/sieve`

Body limit: `MAX_REQUEST_BYTES = 64_000`, enforced while reading. Errors: `payload_too_large` (413), `invalid_json` (400), `invalid_request_body` (400), `query_and_sources_required` (400), `rate_limited` (429).

Common fields:

- `query`: required non-empty string, sliced to 500 chars
- `sources`: required array, length 1..8
- each source: `kind` (default `other`, must be a `SOURCE_KINDS` value), `title` (trimmed, sliced to 160), `url` (http/https, hostname required, no userinfo, sliced to 240), `date` (`YYYY-MM-DD` real calendar date, sliced to 10), `text` (string, max 4000), optional `id` sliced to 40
- optional `qid` sliced to 40; optional `asOf` sliced to 10
- `mode`: `"byok"` selects BYOK; any other value, including omitted, is demo

Demo mode:

- Runs `runSieve(input)`
- Optional `ir` string sliced to 32_000: if `repair === true`, runs deterministic self-check with repair; otherwise snapshots the incoming IR
- Success body is `SieveResult` (`mode: "demo"`)

BYOK mode:

- Requires `cheap` and `frontier` objects with string `apiKey`, `baseUrl`, `model`
- `apiKey` length max 256; `model` sliced to 80
- `baseUrl` must be `https:` and hostname must be in the allowlist above
- Upstream: `POST {base}/chat/completions`, `temperature: 0`, 25s abort
- Keys are request-scoped; the server stores no keys. Demo UI keeps endpoint URL and model in `sessionStorage` (`sieve.cheap`, `sieve.front`); API keys stay in component state for the request
- Extra BYOK errors: `byok_fields_required` (400), `key_too_long` (400), upstream/proxy failure (502) with `{ error, fallback }` where `fallback` is the demo `SieveResult`
- Success body is `SieveResult` plus `mode: "byok"` and `cheapFallback`

`SieveResult` fields: `query`, `asOf`, `rawContext`, `proseSummary`, `ir`, `document`, `validation`, `metrics`, `synthesis`, `stats`, `claims`, `mode`, `selfCheck`, optional `cheapFallback`.

Demo curl must include real sources. Empty `sources: []` fails sanitizer validation.

## Verification and CI

```bash
npm run check:no-cjk
npm run typecheck
npm test
npm run build
```

CI (`.github/workflows/ci.yml`) runs those four commands after `npm ci` on Node 22, for pushes to `main` and for pull requests.

Fixture metrics in `README.md` were reproduced from `runSieve` on the four scenarios (cl100k via `gpt-tokenizer`): Earnings 804/676/645, SDK 729/601/449, RAG 700/572/426, Climate 703/575/430 (raw/prose/SieveIR tokens). Those figures describe the fixtures only.

## Hard repository rules

- No CJK characters or Chinese/fullwidth punctuation anywhere in tracked text. `npm run check:no-cjk` must pass. The scanner uses `git ls-files`, so new files must be tracked before they are included.
- MIT license. Keep `LICENSE` intact.
- Tests are deterministic fixtures. Do not weaken assertions to hide regressions.
- Do not fabricate live, production, or general-retrieval benchmark claims. Fixture numbers are not a general compression, quality, or cost result. UI dollar figures use illustrative prices in `src/protocol/tokenizer.ts` (`frontierInPerM: 3.0`).
- Do not put English sentences on the SieveIR wire.
- BYOK proxying is allowlist-only and HTTPS-only.

## Further reading

- [INTRO.md](INTRO.md): human-oriented overview, screenshots, 30-second demo
- [SPEC.md](SPEC.md): full grammar, zero-prose rules, record meanings
- [README.md](README.md): architecture sketch and fixture table
- [docs/cybernetic-brief.md](docs/cybernetic-brief.md): model, evidence, limitations
