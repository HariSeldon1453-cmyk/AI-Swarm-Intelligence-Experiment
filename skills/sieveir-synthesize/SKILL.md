---
name: "sieveir-synthesize"
description: "Generate final answers strictly from verified SieveIR records via an LLM API, reporting contradictions, bounds, and missing data."
---

# SieveIR synthesize

Generate the final answer strictly from verified SieveIR v1 records. Do not re-read raw source dumps after a checked IR is available.

## What to read

Use only the checked document:

- Surviving facts (`!`)
- Explicit contradictions (`^`)
- Pruned, stale, or outlier claims (`-`)
- Uncertainty bounds (`?`)
- Open gaps (`/`)

Treat interned sources (`$n`) as labels for those records. Do not recover discarded prose from the original retrieval.

## How to report

- Surface contradictions, pruned claims, bounds, and missing data in the answer.
- Report findings in plain language unless the owner explicitly requests raw SieveIR wire output.
- If a requested attribute is an open gap, say that the checked records do not close it.
