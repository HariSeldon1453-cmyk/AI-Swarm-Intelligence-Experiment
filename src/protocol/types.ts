export const SIEVE_VERSION = 1;

export type SourceKind =
  | "filing"
  | "transcript"
  | "docs"
  | "changelog"
  | "news"
  | "issue"
  | "forum"
  | "blog"
  | "social"
  | "handbook"
  | "rag"
  | "other";

export type RelKind =
  | "supports"
  | "contradicts"
  | "supersedes"
  | "cites"
  | "duplicates"
  | "near_dup";

export type PruneReason =
  | "stale"
  | "dup"
  | "near_dup"
  | "outlier"
  | "low_trust"
  | "superseded"
  | "uncorroborated";

export interface SourceInput {
  id?: string;
  kind: SourceKind;
  title: string;
  url: string;
  date: string;
  text: string;
}

export interface QueryInput {
  query: string;
  qid?: string;
  asOf?: string;
  sources: SourceInput[];
  gold?: GoldLabels;
}

export interface GoldLabels {
  facts: Array<{ attr: string; val: string }>;
  contradictions: Array<{ attr: string; a: string; b: string }>;
  pruned: Array<{ attr: string; val: string; why: PruneReason }>;
  gaps: string[];
}

export interface InternEntry {
  ref: string;
  n: number;
  k: string;
  t: SourceKind | "entity" | "query";
  d?: string;
  host?: string;
  path?: string;
  title?: string;
}

export interface FactRecord {
  type: "fact";
  src: string;
  attr: string;
  val: string;
  c: number;
  u?: string;
  q?: string;
  extra: Record<string, string>;
  line: number;
  raw: string;
}

export interface ContraRecord {
  type: "contra";
  attr: string;
  a: string;
  b: string;
  d?: string;
  pref: string;
  why: string;
  c: number;
  extra: Record<string, string>;
  line: number;
  raw: string;
}

export interface PruneRecord {
  type: "prune";
  src: string;
  attr?: string;
  val?: string;
  why: string;
  extra: Record<string, string>;
  line: number;
  raw: string;
}

export interface BoundRecord {
  type: "bound";
  attr: string;
  lo: string;
  hi: string;
  p: number;
  u?: string;
  extra: Record<string, string>;
  line: number;
  raw: string;
}

export interface EdgeRecord {
  type: "edge";
  from: string;
  rel: RelKind;
  to: string;
  attr?: string;
  extra: Record<string, string>;
  line: number;
  raw: string;
}

export interface GapRecord {
  type: "gap";
  attr: string;
  src: string;
  extra: Record<string, string>;
  line: number;
  raw: string;
}

export type SieveRecord =
  | FactRecord
  | ContraRecord
  | PruneRecord
  | BoundRecord
  | EdgeRecord
  | GapRecord;

export interface HeaderRecord {
  v: number;
  q: string;
  nsrc: number;
  nrec: number;
  extra: Record<string, string>;
  line: number;
  raw: string;
}

export interface SieveDocument {
  header: HeaderRecord;
  interns: InternEntry[];
  records: SieveRecord[];
  text: string;
}

export interface ParseIssue {
  line: number;
  col?: number;
  code: string;
  message: string;
  severity: "error" | "warn";
}

export interface ParseResult {
  ok: boolean;
  document: SieveDocument | null;
  issues: ParseIssue[];
}

export interface ValidationResult {
  ok: boolean;
  zeroProse: boolean;
  zeroProseScore: number;
  proseTokens: number;
  issues: ParseIssue[];
  document: SieveDocument | null;
}

export interface Claim {
  sourceIndex: number;
  attr: string;
  val: string;
  raw: string;
  unit?: string;
  numeric?: number;
  confidence: number;
  period?: string;
}

export interface PipelineStats {
  claimsExtracted: number;
  contradictions: number;
  pruned: number;
  factsKept: number;
  gaps: number;
}

export interface DensityPoint {
  id: "raw" | "prose" | "sieve";
  label: string;
  tokens: number;
  signal: number;
  contradictionRecall: number;
  costUsd: number;
  latencyMs: number;
}

export interface Metrics {
  rawTokens: number;
  proseTokens: number;
  sieveTokens: number;
  compressionVsRaw: number;
  compressionVsProse: number;
  zeroProseScore: number;
  proseLeakTokens: number;
  contradictionsCaught: number;
  errorsPruned: number;
  signalRetention: number;
  contradictionRecall: number;
  signalPerToken: number;
  frontierCostRawUsd: number;
  frontierCostSieveUsd: number;
  cheapCostUsd: number;
  estimatedSavingsUsd: number;
  estimatedSavingsPct: number;
  latencyRawMs: number;
  latencySieveMs: number;
  pareto: DensityPoint[];
}

export interface SynthesisDiff {
  kept: string[];
  reconciled: string[];
  pruned: string[];
  gaps: string[];
}

export interface Synthesis {
  answer: string;
  bullets: string[];
  diff: SynthesisDiff;
  confidence: number;
}

export type SelfCheckAxisId =
  | "zero_prose"
  | "referential_integrity"
  | "logical_consistency"
  | "grammar";

export interface SelfCheckIssue {
  axis: SelfCheckAxisId;
  code: string;
  message: string;
  line?: number;
  severity: "error" | "warn";
}

export interface SelfCheckAxis {
  id: SelfCheckAxisId;
  passed: boolean;
  issues: SelfCheckIssue[];
}

export type SelfCheckAction =
  | "inspect"
  | "model_retry"
  | "deterministic_repair"
  | "demo_fallback";

export interface SelfCheckAttempt {
  attempt: number;
  action: SelfCheckAction;
  passed: boolean;
  ir: string;
  checks: SelfCheckAxis[];
  issues: SelfCheckIssue[];
}

export interface SelfCheckReport {
  passed: boolean;
  attempts: number;
  checks: SelfCheckAxis[];
  repairedIssues: SelfCheckIssue[];
  remainingIssues: SelfCheckIssue[];
  trace: SelfCheckAttempt[];
}

export interface SieveResult {
  query: string;
  asOf: string;
  rawContext: string;
  proseSummary: string;
  ir: string;
  document: SieveDocument;
  validation: ValidationResult;
  metrics: Metrics;
  synthesis: Synthesis;
  stats: PipelineStats;
  claims: Claim[];
  mode: "demo" | "byok";
  selfCheck: SelfCheckReport;
  cheapFallback?: boolean;
}
