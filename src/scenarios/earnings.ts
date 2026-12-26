import type { QueryInput } from "@/protocol/types";

export const earningsScenario: QueryInput = {
  query: "What was Acme Robotics Q3 2026 revenue and EPS, and did they issue Q4 guidance?",
  qid: "acme.q3.rev",
  asOf: "2026-10-31",
  sources: [
    {
      id: "acme_10q",
      kind: "filing",
      title: "Acme Robotics Form 10-Q Q3 2026",
      url: "https://www.sec.gov/Archives/edgar/data/000123/acme-10q-2026q3.htm",
      date: "2026-10-28",
      text: "Acme Robotics, Inc. Form 10-Q for the quarter ended September 30, 2026. Total revenue was $4.21 billion, compared with $3.74 billion in the prior-year quarter. Diluted earnings per share (EPS) was $1.84. Gross margin was 41.2%. The company did not provide Q4 guidance in this filing. Cash and equivalents were $2.10 billion.",
    },
    {
      id: "acme_call",
      kind: "transcript",
      title: "Acme Q3 2026 earnings call transcript",
      url: "https://investors.acme.example/events/q3-2026-transcript",
      date: "2026-10-28",
      text: "CFO: Total revenue was $4.21 billion and EPS was $1.84. Gross margin was 41.2%. Operator, we will not issue Q4 guidance on this call. We did not provide Q4 guidance.",
    },
    {
      id: "reuters_q3",
      kind: "news",
      title: "Reuters: Acme Robotics Q3 revenue",
      url: "https://www.reuters.com/markets/acme-robotics-q3-2026",
      date: "2026-10-29",
      text: "Acme Robotics reported Q3 revenue of $4.20 billion and EPS of $1.84, Reuters said. Analysts had expected revenue of $4.05 billion. The company did not provide Q4 guidance.",
    },
    {
      id: "blog_preview",
      kind: "blog",
      title: "Acme blog: 2025 Q3 preview still ranking",
      url: "https://acme.example/blog/q3-preview-2025",
      date: "2025-01-14",
      text: "We are on track for Q3 revenue of $3.8 billion this year, the January 2025 preview claimed. Gross margin was 38.0% in that older outlook. This post is still indexed by several RAG crawlers.",
    },
    {
      id: "social_5b",
      kind: "social",
      title: "Viral post claiming a $5B quarter",
      url: "https://x.com/marketsfan/status/1980000001",
      date: "2026-10-29",
      text: "Acme crushed it, $5 billion quarter. Revenue $5 billion. EPS was $2.40. Ignore the filing.",
    },
    {
      id: "sa_comment",
      kind: "forum",
      title: "Forum note with a wrong margin",
      url: "https://forum.example/acme-q3-margin",
      date: "2026-10-29",
      text: "Revenue of $4.21 billion looks right but gross margin was 44.0% if you add back stock comp, a commenter wrote. EPS was $1.84.",
    },
  ],
  gold: {
    facts: [
      { attr: "rev", val: "4.21e9" },
      { attr: "eps", val: "1.84" },
      { attr: "gm", val: "41.2pct" },
      { attr: "guide_q4", val: "none" },
    ],
    contradictions: [
      { attr: "rev", a: "4.21e9", b: "3.8e9" },
      { attr: "rev", a: "4.21e9", b: "5e9" },
      { attr: "gm", a: "41.2pct", b: "44pct" },
    ],
    pruned: [
      { attr: "rev", val: "3.8e9", why: "stale" },
      { attr: "rev", val: "5e9", why: "outlier" },
    ],
    gaps: [],
  },
};
