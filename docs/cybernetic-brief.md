# SieveIR as a cybernetic retrieval interface

## Abstract

Retrieval-augmented generation sends a downstream model a context assembled from heterogeneous sources. That context can contain duplication, stale claims, conflicting values, and unsupported assertions. SieveIR is a prototype intermediate representation for making selected parts of that transformation explicit: a compiler maps source material to typed records, validators check structural and consistency properties, and bounded repair can feed diagnostics back to the emitting layer. This brief uses cybernetics as a lens for discussing feedback and observability. It does not claim autonomous learning, a learned control policy, or general production efficacy.

## System model

Let a query and candidate source set be the input state. The compiler emits a SieveIR document containing interned references and typed records for facts, contradictions, pruned claims, uncertainty bounds, relations, and gaps. A validator observes properties of that output: grammar, reference integrity, zero-prose constraints, header counts, and selected logical consistency checks.

The pipeline can be represented as:

```text
sources → compile → SieveIR → validate → downstream synthesis
               ↑          |
               └ diagnostics / bounded repair
```

The feedback path is narrow and explicit. A failed check produces diagnostics; supported diagnostics may be used for a deterministic repair or sent back to a BYOK model for up to three attempts. The self-check report records the checks, attempts, repaired issues, and remaining issues. This is error detection and bounded correction, not a feedback controller that updates its policy from deployment outcomes.

## Cybernetic interpretation

Three concepts are useful for interpreting the design:

1. **A constrained communication channel.** The wire format spends tokens on typed records instead of repeated prose. Source interning makes repeated references cheaper. The goal is not merely to shorten text: contradictions and gaps are represented explicitly.
2. **Observability.** Validation returns structured status and diagnostics instead of silently treating malformed output as valid. The demo makes the IR, checks, repairs, and token metrics inspectable.
3. **Feedback with a bound.** Diagnostics can influence a subsequent emission attempt, but the loop is capped. A bound makes failure behavior inspectable and prevents an open-ended retry process.

The interface does not currently estimate hidden system state, tune a policy from measured downstream outcomes, or prove that the emitted representation preserves all useful information. These would require additional mechanisms and evaluation.

## What the current evidence says

The repository includes four deterministic scenarios: earnings conflict, SDK debugging, noisy RAG, and climate figures. Its fixture tests report token counts under `cl100k`, gold-fact retention, contradiction recall, pruning, and prose leakage. These tests support reproducibility for those fixtures and help inspect the representation and validator.

They do **not** establish a general compression advantage, answer-quality improvement, robust contradiction detection, or cost reduction on live or production retrieval. The fixtures are intentionally small. The dollar estimate in the UI uses an illustrative frontier-input price; on these short examples, the cheap-layer pass can outweigh the estimated savings. Larger, representative workloads remain an empirical question.

## Evaluation questions

- How do compression, fact retention, and contradiction recall change across larger and more diverse corpora?
- Which source-quality and domain conditions cause the compiler to prune useful evidence?
- Does explicit contradiction structure change downstream answer quality or calibration?
- At what input size does compiler and repair cost become worthwhile?
- How often does the validator detect meaningful failures, and how often does repair introduce new ones?

An evaluation should report corpus construction, source distributions, model versions, tokenization, cost assumptions, quality metrics, and uncertainty. It should compare against raw retrieval and prose summarization on the same inputs, and separately measure the compiler pass rather than hiding it in a token ratio.

## Scope and reproducibility

The local demo is deterministic and requires no API key. BYOK mode is optional and depends on user-supplied compatible endpoints and credentials. Fixtures are illustrative data, not live filings or official climate statements. The [SieveIR v1 specification](../SPEC.md) defines the current wire format; run `npm test` to reproduce the fixture checks.

## Presentation references

The project’s observability-first documentation and separation of overview from technical contract were informed by open-source project presentation patterns in [OpenTelemetry documentation](https://github.com/open-telemetry/opentelemetry.io) and [Langfuse](https://github.com/langfuse/langfuse). These are references for communication structure, not runtime dependencies or copied implementation.
