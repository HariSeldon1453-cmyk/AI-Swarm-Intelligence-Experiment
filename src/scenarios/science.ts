import type { QueryInput } from "@/protocol/types";

export const scienceScenario: QueryInput = {
  query: "What is the assessed global surface temperature anomaly in °C, and is 1.5 already reached?",
  qid: "gistemp.anomaly",
  asOf: "2026-12-20",
  sources: [
    {
      id: "ipcc_ar6",
      kind: "filing",
      title: "IPCC AR6 WG1 headline statement (demo fixture)",
      url: "https://www.ipcc.ch/report/ar6/wg1/demo-fixture",
      date: "2021-08-09",
      text: "Global surface temperature was 1.09 °C above 1850-1900 in 2011-2020. This assessed anomaly is the AR6 baseline figure used in the demo corpus.",
    },
    {
      id: "nasa_2024",
      kind: "docs",
      title: "NASA GISTEMP annual note 2024 (demo fixture)",
      url: "https://data.giss.nasa.gov/gistemp/demo-2024",
      date: "2025-01-14",
      text: "The 2024 annual temperature anomaly was 1.29 °C above the pre-industrial baseline. Warming of 1.29 °C was reported for the calendar year.",
    },
    {
      id: "wmo_2025",
      kind: "news",
      title: "WMO provisional 2025 climate statement (demo fixture)",
      url: "https://wmo.int/demo-2025-statement",
      date: "2026-01-12",
      text: "Provisional figures put 2025 warming at 1.31 °C above pre-industrial. A single hot year is not the long-term assessed anomaly.",
    },
    {
      id: "headline_15",
      kind: "news",
      title: "Tabloid headline: Earth already at 1.5",
      url: "https://news.example/earth-already-1-5",
      date: "2026-02-02",
      text: "Earth has already hit 1.5 °C, the headline claimed, citing a single hot month. Temperature 1.5 °C was presented as the new baseline.",
    },
    {
      id: "textbook",
      kind: "handbook",
      title: "Undergraduate textbook reprint 2014",
      url: "https://edu.example/climate-textbook-2014",
      date: "2014-05-01",
      text: "Observed warming of 0.8 °C relative to pre-industrial is printed in this 2014 textbook chapter, still present in a university RAG index.",
    },
    {
      id: "blog_2c",
      kind: "blog",
      title: "Blog claiming 2 °C already",
      url: "https://climateblog.example/already-2c",
      date: "2026-03-11",
      text: "We are already at 2.0 °C of warming, the blog asserted, without a dataset. Temperature 2.0 °C was given as fact.",
    },
  ],
  gold: {
    facts: [
      { attr: "temp_c", val: "1.09" },
      { attr: "temp_c", val: "1.29" },
    ],
    contradictions: [
      { attr: "temp_c", a: "1.09", b: "0.8" },
      { attr: "temp_c", a: "1.09", b: "1.5" },
    ],
    pruned: [
      { attr: "temp_c", val: "0.8", why: "stale" },
      { attr: "temp_c", val: "2", why: "outlier" },
    ],
    gaps: [],
  },
};
