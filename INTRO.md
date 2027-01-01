<p align="center">
  <img src="public/favicon.svg" alt="SieveIR mark" width="72" height="72" />
</p>

<h1 align="center">SieveIR</h1>

<p align="center">
  <strong>Turn noisy retrieved context into a compact, checked signal a frontier model can read.</strong>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license" /></a>
  <a href="tsconfig.json"><img src="https://img.shields.io/badge/TypeScript-5.9-3178C6.svg?logo=typescript&amp;logoColor=white" alt="TypeScript" /></a>
  <a href="#try-it-in-30-seconds"><img src="https://img.shields.io/badge/demo-zero--key-brightgreen.svg" alt="Zero-key demo" /></a>
  <a href="https://github.com/HariSeldon1453-cmyk/AI-Swarm-Intelligence-Experiment/actions/workflows/ci.yml"><img src="https://github.com/HariSeldon1453-cmyk/AI-Swarm-Intelligence-Experiment/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
</p>

<p align="center">
  <a href="#try-it-in-30-seconds">Quickstart</a> ·
  <a href="#live-scenarios">Live Scenarios</a> ·
  <a href="#how-it-works-in-3-panes">Architecture</a> ·
  <a href="SPEC.md">Spec</a> ·
  <a href="AGENTS.md">For AI Readers (AGENTS.md)</a>
</p>

<p align="center">
  <img src="public/sieveir-demo.png" alt="SieveIR demo running the Earnings conflict scenario in zero-key sandbox mode, with raw retrieval, zero-prose SieveIR and self-check, and frontier synthesis" />
</p>

<p align="center"><em>Zero-key demo run: raw retrieval, then zero-prose SieveIR with self-check, then frontier synthesis.</em></p>

<details>
<summary>View full-page screenshot</summary>

![Full-page SieveIR demo of the same zero-key Earnings conflict run, showing all three panes, the Pareto frontier chart, and the density and cost table](public/sieveir-demo-full.png)

</details>

SieveIR is an inspectable retrieval compiler. A cheap layer extracts, compares, and prunes. It does not write prose. The wire format records interned sources, typed facts, explicit contradictions, pruned errors, uncertainty bounds, relations, and open gaps. A bounded self-check loop makes format and consistency failures visible and can repair supported issues.

MIT licensed. The interactive demo boots with no API keys.

## Why SieveIR?

- **Raw RAG dumps spend the context window on packaging.** Titles, URLs, boilerplate, and repeated sentences crowd out the facts a downstream model actually needs.
- **Prose summaries spend tokens on scaffolding.** Natural-language restatements can also leave source conflicts implicit, so the frontier model has to rediscover the disagreement.
- **SieveIR keeps the transformation inspectable.** Sources are interned once. Surviving facts, contradictions, discards, and gaps stay on the wire as typed records, with zero English sentences.
- **Failures are checked before synthesis.** Self-check reports prose leakage, broken references, count mismatches, and fact/prune collisions, then a bounded repair pass can restore valid SieveIR.

## How it works (in 3 panes)

The demo UI is three panes, matching the pipeline:

1. **Raw retrieval.** The query and candidate sources arrive as ordinary text: filings, transcripts, news, blogs, forum posts, and similar material.
2. **Cheap layer (SieveIR + self-check).** A deterministic demo compiler, or an optional BYOK cheap model, emits SieveIR. Self-check inspects four axes: zero-prose, referential integrity, logical consistency, and grammar. Repair is capped at 3 attempts.
3. **Frontier synthesis.** A downstream reader uses the checked IR. In the zero-key demo this is a local synthesizer. In BYOK mode it can be an OpenAI-compatible frontier model. If the IR fails validation, the demo frontier pane pauses instead of inventing an answer from leaked prose.

Tiny annotated excerpt from the deterministic Earnings conflict compile (`runSieve` on `src/scenarios/earnings.ts`):

```
H v=1 q=acme.q3.rev nsrc=6 nrec=21 asof=2026-10-31   # header: version, query id, source count, record count
$1 k=acme.10q t=filing d=2026-10-28 host=www.sec.gov  # intern source $1 once; later lines reuse $1
! $1 attr=rev val=4.21e9 c=0.99 u=usd                 # surviving fact from $1
^ attr=rev a=$1:4.21e9 b=$5:5e9 d=-7.9e8 pref=$1 why=filing_gt_social c=0.99  # explicit contradiction
- $4 attr=rev val=3.8e9 why=stale age=655d            # pruned stale claim
> $2 supports $1                                      # relation: $2 corroborates $1
```

Record prefixes: `H` header, `$n` interned source, `!` fact, `^` contradiction, `-` prune, `?` uncertainty bound, `>` relation, `/` open gap. Hover a line in the demo to decode it. Full grammar lives in [SPEC.md](SPEC.md).

## Try it in 30 seconds

```bash
npm install
npm run dev
```

Open [http://localhost:43123](http://localhost:43123). No API keys required.

Optional library call, same zero-key compiler:

```ts
import { runSieve } from "./src/protocol/run";
import { earningsScenario } from "./src/scenarios/earnings";

const result = runSieve(earningsScenario);
console.log(result.ir);
console.log(result.metrics.compressionVsRaw);
```

### Live scenarios

The demo ships four deterministic fixtures. They are labeled demo data, not live filings or official climate statements.

- **Earnings conflict.** 10-Q vs Reuters vs a stale blog vs a viral $5B post.
- **SDK debug.** `connect()` fails on Node 22; a 2024 forum post still recommends `legacyHandshake`.
- **Noisy RAG.** Current ACH policy vs a 2023 handbook, a cancelled unlimited plan, and a fake $100k chunk.
- **Climate figures.** Assessment and annual notes vs a 1.5 °C headline, a 2014 textbook, and a 2 °C blog.

In the sandbox you can inject prose, a dangling `$n` ref, or a prune/fact collision, then run Auto-repair to watch the deterministic pass restore valid SieveIR.

Fixture token counts in [README.md](README.md) describe these four scenarios only. They are not a live or production retrieval claim.

## Deeper reading

- [README.md](README.md): project overview, architecture sketch, fixture metrics, and `/api/sieve` notes
- [SPEC.md](SPEC.md): SieveIR v1 grammar, zero-prose rules, and self-check contract
- [docs/cybernetic-brief.md](docs/cybernetic-brief.md): cybernetic framing, evidence, and limitations
- [AGENTS.md](AGENTS.md): compact repository guide for coding agents
- [Project Belisarius (Grok App)](https://grok-bot.directory/apps/project-belisarius)

## License

MIT. See [LICENSE](LICENSE).
