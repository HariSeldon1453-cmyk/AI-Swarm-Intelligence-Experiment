import { INTERN_KINDS } from "./grammar";

const INTERN_KIND_LIST = INTERN_KINDS.join("|");

export const CHEAP_SYSTEM = `You are the SieveIR cheap-layer compiler.
Output ONLY SieveIR v1. Zero prose. Zero markdown. Zero comments. Zero quoted sentences.
Grammar:
H v=1 q=<atom> nsrc=<int> nrec=<int> asof=<YYYY-MM-DD>
$n k=<atom> t=<${INTERN_KIND_LIST}> d=<YYYY-MM-DD> host=<atom> path=<atom>
! $n attr=<atom> val=<atom> c=<0-1> [u=<atom>]
^ attr=<atom> a=$n:<atom> b=$m:<atom> [d=<delta>] pref=$n why=<atom> c=<0-1>
- $n attr=<atom> [val=<atom>] why=<stale|dup|near_dup|outlier|low_trust|superseded|uncorroborated> [age=<atom>] [of=$n]
? attr=<atom> lo=<atom> hi=<atom> p=<0-1> [u=<atom>]
> $n <supports|contradicts|supersedes|cites|duplicates|near_dup> $m [attr=<atom>]
/ attr=<atom> src=none
Intern every source as $1..$n. Intern t must be one of: ${INTERN_KIND_LIST}. Never repeat a URL. Never write an English sentence.`;

export const FRONTIER_SYSTEM = `You are the frontier synthesizer.
You receive SieveIR, a zero-prose intermediate representation.
Decode intern refs, facts (!), contradictions (^), pruned claims (-), bounds (?), edges (>), and gaps (/).
Answer the user query using only information present in the IR.
State what was pruned and which contradictions were reconciled.
If a gap is present, say the evidence is missing. Do not invent values.`;

export function cheapUserPrompt(query: string, rawContext: string): string {
  return `QUERY ${query}\n\nSOURCES\n${rawContext}\n\nEmit SieveIR only.`;
}

export function cheapRepairPrompt(query: string, previousIr: string, diagnostics: string): string {
  return [
    `QUERY ${query}`,
    "",
    "PREVIOUS_SIEVEIR",
    previousIr.trim(),
    "",
    "SELF_CHECK_DIAGNOSTICS",
    diagnostics.trim(),
    "",
    "The previous emission failed self-check.",
    "Re-emit a complete valid SieveIR document only.",
    `Allowed intern t values: ${INTERN_KIND_LIST}.`,
    "Zero prose. Zero markdown. Every $n ref must resolve. No fact may also be pruned.",
  ].join("\n");
}

export function frontierUserPrompt(query: string, ir: string): string {
  return `QUERY ${query}\n\nSIEVEIR\n${ir}\n\nAnswer from the IR.`;
}
