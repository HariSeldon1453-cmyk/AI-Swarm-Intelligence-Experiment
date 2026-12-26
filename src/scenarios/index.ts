import type { QueryInput } from "@/protocol/types";
import { earningsScenario } from "./earnings";
import { ragScenario } from "./rag";
import { scienceScenario } from "./science";
import { sdkScenario } from "./sdk";

export interface DemoScenario {
  id: string;
  label: string;
  kicker: string;
  blurb: string;
  input: QueryInput;
}

export const SCENARIOS: DemoScenario[] = [
  {
    id: "earnings",
    label: "Earnings conflict",
    kicker: "Filings vs wires vs a stale blog",
    blurb: "Q3 revenue, EPS, margin, and a missing guidance line, with a viral $5B claim.",
    input: earningsScenario,
  },
  {
    id: "sdk",
    label: "SDK debug",
    kicker: "Issue vs README vs changelog",
    blurb: "connect() fails on Node 22. A 2024 forum post still recommends legacyHandshake.",
    input: sdkScenario,
  },
  {
    id: "rag",
    label: "Noisy RAG",
    kicker: "Policy vs handbook vs hallucination",
    blurb: "ACH limit retrieval with a 2023 handbook, a cancelled unlimited plan, and a fake $100k chunk.",
    input: ragScenario,
  },
  {
    id: "science",
    label: "Climate figures",
    kicker: "Assessment vs headline vs textbook",
    blurb: "Anomaly figures from assessment, annual notes, a 1.5 °C headline, and a 2014 reprint.",
    input: scienceScenario,
  },
];

export function getScenario(id: string): DemoScenario {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}
