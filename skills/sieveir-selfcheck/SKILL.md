---
name: "sieveir-selfcheck"
description: "Validate SieveIR records across 4 checks (no prose, references, consistency, grammar) and run up to 3 repair passes locally or via /api/sieve."
---

# SieveIR self-check

Validate compiled SieveIR before synthesis. Run the 4-axis self-check and a bounded repair loop (max 3 attempts).

## Four validation axes

1. `zero_prose`: prose token count is 0 and no sentence leaks.
2. `referential_integrity`: every `$n` resolves; intern IDs are dense from `$1`.
3. `logical_consistency`: no fact is simultaneously verified and pruned; contradiction sides cite distinct refs and values; `pref` is one of the two sides.
4. `grammar`: every line parses; header `nsrc` and `nrec` match the intern table and record list.

## Bounded repair loop

`MAX_SELF_CHECK_ATTEMPTS = 3`.

- Local / demo: `runSieve(input)` in `src/protocol/run.ts` compiles, then runs deterministic self-check with repair (zero API keys).
- Deterministic repair strips leaked prose, drops dangling refs, and resolves prune/fact collisions.
- BYOK: model self-check feeds diagnostics back to the cheap model, then optional deterministic repair. If checks still fail, `/api/sieve` falls back to demo IR.

## Local and API usage

- Local deterministic compile + self-check: `runSieve(input)` in `src/protocol/run.ts`.
- HTTP: `POST /api/sieve` with `{ query, sources, mode: "demo" | "byok" }`.
  - `sources`: 1..8 items.
  - Body limit: 64 KB.
  - BYOK keys are request-scoped. The server stores no keys.
  - BYOK `baseUrl` must be HTTPS and the hostname must be on the allowlist.
- Repo checks: `npm run check:no-cjk && npm run typecheck && npm test && npm run build`.
