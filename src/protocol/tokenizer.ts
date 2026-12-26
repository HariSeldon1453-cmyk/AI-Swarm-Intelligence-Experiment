import { encode } from "gpt-tokenizer";

/** cl100k_base token count. Falls back to a 4-char heuristic if encode throws. */
export function countTokens(text: string): number {
  if (!text) return 0;
  try {
    return encode(text).length;
  } catch {
    return Math.max(1, Math.ceil(text.length / 4));
  }
}

export function countLines(text: string): number {
  if (!text) return 0;
  return text.split(/\n/).filter((l) => l.trim().length > 0).length;
}

/** Illustrative list prices used only for the demo cost panel. */
export const PRICE = {
  frontierInPerM: 3.0,
  cheapInPerM: 0.15,
  cheapOutPerM: 0.6,
} as const;

export function frontierCostUsd(tokens: number): number {
  return (tokens / 1_000_000) * PRICE.frontierInPerM;
}

export function cheapCostUsd(inTokens: number, outTokens: number): number {
  return (
    (inTokens / 1_000_000) * PRICE.cheapInPerM +
    (outTokens / 1_000_000) * PRICE.cheapOutPerM
  );
}

/** Rough latency model: 0.012 ms/token prefill + fixed overhead. */
export function estimateLatencyMs(tokens: number, overheadMs: number): number {
  return Math.round(overheadMs + tokens * 0.012);
}
