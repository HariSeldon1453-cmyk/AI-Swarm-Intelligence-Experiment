![SieveIR Interactive Pipeline Overview](docs/sieveir-overview.png)

![SieveIR Full Pipeline, Pareto Frontier, and Density & Cost](docs/sieveir-full.png)

# SieveIR Sorin

**SieveIR Sorin** (`sieveir-sorin`, formerly `AI-Swarm-Intelligence-Experiment`) is a public modular AI integrator and multi-agent swarm orchestration project. SieveIR, described below, is its existing retrieval and context-compilation component.

**Public read-only repository.** Public visibility does not grant write access. External or unfamiliar modifications must be submitted as a formal pull request application and require explicit maintainer approval. See [CONTRIBUTING.md](CONTRIBUTING.md).

**A feedback loop for retrieved context.** SieveIR is an inspectable retrieval compiler: it turns noisy multi-source context into a compact, zero-prose intermediate representation, checks that representation, and gives a frontier model a typed signal to synthesize from.

The cheap layer may extract, compare, and prune. It does not write prose. SieveIR records interned sources, typed facts, explicit contradictions, pruned errors, uncertainty bounds, relations, and open gaps. A bounded self-check loop makes format and consistency failures observable and can repair supported issues.

MIT licensed. The interactive demo boots with no API keys.

**Start here:** [Run the demo](#quickstart) · [Research overview](src/app/research/page.tsx) · [Specification](SPEC.md) · [Paper-style explainer](docs/cybernetic-brief.md) · [Release draft](docs/releases/v0.1.0.md) · [Project Belisarius (Grok App)](https://grok-bot.directory/apps/project-belisarius)

## Thesis

Frontier context is a constrained communication channel. Raw RAG dumps spend tokens on titles, URLs, boilerplate, and repeated sentences. Prose summaries spend tokens on natural-language scaffolding and can leave conflicts implicit.

SieveIR makes the transformation inspectable:

1. **Observe:** receive a query and noisy, multi-source context.
2. **Encode:** compile the context to typed SieveIR records, without English sentences on the wire.
3. **Check:** validate prose leakage, references, counts, and consistency; report issues and bounded repairs.
4. **Use:** synthesize downstream from the checked representation.

### Cybernetic reading

SieveIR can be understood as a small feedback system, not as an autonomous agent: context enters a constrained channel, the compiler transforms it, validators expose deviations, and repair feeds those diagnostics back into another bounded attempt. This framing foregrounds observability and error correction; it does not claim that the current prototype learns from deployment or adapts its control policy.

The [research overview](src/app/research/page.tsx) explains the system roles and evidence. The [paper-style brief](docs/cybernetic-brief.md) describes the model and its limits.

## Architecture

```
  query + sources
        |
        v
 +------------------+    zero-prose IR     +------------------+
 | compile & check  | -------------------> | frontier model   |
 | extract / prune  |  $1 $2 ! ^ - ? > /  | synthesize       |
 | validate / repair| <--- diagnostics --- |                  |
 +------------------+                      +------------------+
```

- `src/protocol/` - parser, validator, compiler, self-check, repair loop, metrics
- `src/scenarios/` - four zero-key fixtures
- `src/app/` - interactive demo and `/api/sieve`
- `src/app/research/` - project overview for researchers
- `docs/cybernetic-brief.md` - cybernetic framing, evidence, and limitations
- `docs/releases/v0.1.0.md` - unpublished release-copy draft
- `SPEC.md` - grammar and information-theoretic rationale
- `.github/workflows/ci.yml` - install, CJK scan, tests, and production build

## Semi-language, short form

```
H v=1 q=acme.q3.rev nsrc=6 nrec=18 asof=2026-10-31
$1 k=acme.10q t=filing d=2026-10-28 host=www.sec.gov
! $1 attr=rev val=4.21e9 c=0.99 u=usd
^ attr=rev a=$1:4.21e9 b=$5:5e9 d=-7.9e8 pref=$1 why=filing_gt_social c=0.99
- $4 attr=rev val=3.8e9 why=stale age=655d
> $2 supports $1
/ attr=guide_q4 src=none
```

Hover any line in the demo to decode it. The wire format stays machine-facing.

## Benchmarks

Numbers below come from `npm test` fixtures, counted with cl100k (`gpt-tokenizer`). Utility on the Pareto panel mixes gold-fact retention with explicit contradiction recall. Raw dumps and prose summaries can contain both numbers without marking the conflict.

| Scenario | Raw tok | Prose tok | SieveIR tok | vs raw | vs prose | Facts | Contra recall | Pruned | Prose tok on wire |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Earnings conflict | 804 | 676 | 645 | 1.25× | 1.05× | 1.00 | 1.00 | 9 | 0 |
| SDK debug | 729 | 601 | 449 | 1.62× | 1.34× | 1.00 | 1.00 | 5 | 0 |
| Noisy RAG | 700 | 572 | 426 | 1.64× | 1.34× | 1.00 | 1.00 | 5 | 0 |
| Climate figures | 703 | 575 | 430 | 1.63× | 1.34× | 1.00 | 1.00 | 3 | 0 |

These fixtures are short on purpose, so a screenshot can show the whole IR. The figures describe these four deterministic fixtures only; they do not establish general performance on live or production retrieval. The larger-RAG motivation is a hypothesis to evaluate on representative workloads, not a result reported here. Dollar estimates in the UI use an illustrative $3 / 1M frontier input price and include the cheap-layer pass; on these short fixtures the cheap-layer pass can outweigh the savings.

## Quickstart

```bash
npm install
npm run check:no-cjk
npm test
npm run build
npm run dev
```

Open [http://localhost:43123](http://localhost:43123). No keys required.

```ts
import { runSieve } from "./src/protocol/run";
import { earningsScenario } from "./src/scenarios/earnings";

const result = runSieve(earningsScenario);
console.log(result.ir);
console.log(result.metrics.compressionVsRaw);
```

### `/api/sieve`

Demo mode, no secrets:

```bash
curl -s http://localhost:43123/api/sieve \
  -H "Content-Type: application/json" \
  -d '{"mode":"demo","query":"What was Acme Robotics Q3 2026 revenue and EPS, and did they issue Q4 guidance?","qid":"acme.q3.rev","asOf":"2026-10-31","sources":[]}'
```

The demo UI posts the scenario sources. Every response includes a `selfCheck` audit trace. In the sandbox you can inject prose, a dangling `$n` ref, or a prune/fact collision, then run Auto-repair to watch the deterministic pass restore valid SieveIR.

BYOK mode accepts an OpenAI-compatible cheap model and frontier model. If the cheap model leaks prose or emits invalid IR, `/api/sieve` feeds the self-check diagnostics back for up to 3 attempts. Keys stay in the browser session and are proxied only to an allowlisted host (`api.openai.com`, `api.groq.com`, `openrouter.ai`, and a few others). The server stores no keys.

The API enforces a 64 KB request-body limit while reading the body and validates source kinds, URLs, and dates. By default, forwarded client IP headers are untrusted and share one rate-limit bucket. When deployed behind a proxy that sanitizes `X-Forwarded-For`, set `SIEVE_TRUSTED_PROXY_HOPS` to the number of trusted proxy addresses appended to the right side of that header; configure `0` when the proxy appends only the client IP.

## Demo scenarios

- **Earnings conflict** — 10-Q vs Reuters vs a stale blog vs a viral $5B post.
- **SDK debug** — `connect()` fails on Node 22; a 2024 forum post still recommends `legacyHandshake`.
- **Noisy RAG** — current ACH policy vs a 2023 handbook, a cancelled unlimited plan, and a fake $100k chunk.
- **Climate figures** — assessment and annual notes vs a 1.5 °C headline, a 2014 textbook, and a 2 °C blog.

Fixtures are labeled demo data. They are not live filings or official climate statements.

## License

MIT. See `LICENSE`.
