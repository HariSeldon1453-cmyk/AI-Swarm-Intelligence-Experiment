import type { QueryInput } from "@/protocol/types";

export const ragScenario: QueryInput = {
  query: "What is the current daily ACH transfer limit for a verified retail account?",
  qid: "northline.ach.limit",
  asOf: "2026-12-01",
  sources: [
    {
      id: "policy_2026",
      kind: "filing",
      title: "Retail payments policy 2026.4",
      url: "https://policy.northline.example/retail-payments-2026-4.pdf",
      date: "2026-09-15",
      text: "Effective 2026-09-15. The daily ACH limit is $25,000 for a verified retail account. Domestic wire limit is $25,000 and shares the same daily cap. Unverified accounts remain at $1,000.",
    },
    {
      id: "support_macro",
      kind: "docs",
      title: "Support macro ACH_LIMIT_CURRENT",
      url: "https://support.northline.example/macros/ach-limit",
      date: "2026-09-16",
      text: "Tell the customer: the daily ACH limit is $25,000 after verification. Quote policy 2026.4. Do not mention legacy caps.",
    },
    {
      id: "handbook_2023",
      kind: "handbook",
      title: "Employee handbook 2023 payments chapter",
      url: "https://intranet.northline.example/handbook-2023.pdf",
      date: "2023-04-02",
      text: "The daily ACH limit is $10,000 for verified retail accounts. This 2023 handbook is still stored in the RAG corpus and outranks newer PDFs on keyword match for ACH limit.",
    },
    {
      id: "blog_premium",
      kind: "blog",
      title: "Marketing post: premium that never shipped",
      url: "https://northline.example/blog/premium-unlimited",
      date: "2024-11-20",
      text: "Premium accounts have unlimited transfers, the 2024 campaign draft said. Daily ACH limit would be unlimited for Premium. The product was cancelled.",
    },
    {
      id: "halluc_chunk",
      kind: "rag",
      title: "Noisy RAG chunk with official tone",
      url: "https://rag.northline.example/chunk/88421",
      date: "2026-08-01",
      text: "POLICY EXCERPT. The daily ACH limit is $100,000 for verified retail accounts. This chunk has no document id in the source system and conflicts with policy 2026.4.",
    },
    {
      id: "faq_wires",
      kind: "docs",
      title: "FAQ: ACH versus wires",
      url: "https://northline.example/faq/wires-ach",
      date: "2026-10-02",
      text: "ACH and domestic wires share the same daily cap. The daily ACH limit is $25,000. Wire limit is $25,000.",
    },
  ],
  gold: {
    facts: [
      { attr: "ach_limit", val: "25000" },
      { attr: "wire_limit", val: "25000" },
    ],
    contradictions: [
      { attr: "ach_limit", a: "25000", b: "10000" },
      { attr: "ach_limit", a: "25000", b: "100000" },
    ],
    pruned: [
      { attr: "ach_limit", val: "10000", why: "stale" },
      { attr: "ach_limit", val: "100000", why: "outlier" },
    ],
    gaps: [],
  },
};
