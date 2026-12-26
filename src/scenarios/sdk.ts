import type { QueryInput } from "@/protocol/types";

export const sdkScenario: QueryInput = {
  query: "Why does @acme/kv connect() fail on Node 22 and what should we change?",
  qid: "acme.kv.node22",
  asOf: "2026-11-12",
  sources: [
    {
      id: "issue_441",
      kind: "issue",
      title: "GitHub issue 441: connect() throws on Node 22",
      url: "https://github.com/acme/kv/issues/441",
      date: "2026-11-02",
      text: "On Node 22, connect() throws ERR_LEGACY_HANDSHAKE during the TLS preface. Workaround from the reporter: set ACME_HANDSHAKE=v2. Reproduced on @acme/kv version 3.1.2. Node 22 rejects the legacy preface.",
    },
    {
      id: "readme_32",
      kind: "docs",
      title: "README for @acme/kv 3.2.0",
      url: "https://github.com/acme/kv/blob/v3.2.0/README.md",
      date: "2026-03-18",
      text: "Install @acme/kv version 3.2.0. Call connect() with the default handshake. Example: const client = connect({ url }).",
    },
    {
      id: "changelog_340",
      kind: "changelog",
      title: "CHANGELOG 3.4.0 handshake v2 default",
      url: "https://github.com/acme/kv/blob/main/CHANGELOG.md",
      date: "2026-10-21",
      text: "3.4.0: handshake v2 is the default. ACME_HANDSHAKE was removed. Node 22 is supported. Legacy clients must upgrade. Latest release is 3.4.1 with a follow-up timeout fix.",
    },
    {
      id: "npm_latest",
      kind: "docs",
      title: "npm registry page for @acme/kv",
      url: "https://www.npmjs.com/package/@acme/kv",
      date: "2026-11-10",
      text: "Latest release is 3.4.1. Node 22 supported. connect() uses handshake v2 by default.",
    },
    {
      id: "so_2024",
      kind: "forum",
      title: "StackOverflow answer from 2024",
      url: "https://stackoverflow.com/questions/700001/acme-kv-handshake",
      date: "2024-06-02",
      text: "If connect() fails, set legacyHandshake: true in the client options. This answer targets @acme/kv version 2.8.0 and Node 18.",
    },
    {
      id: "user_pkg",
      kind: "rag",
      title: "User project package.json snippet",
      url: "https://git.example/app/package.json",
      date: "2026-11-11",
      text: "dependencies include @acme/kv version 3.1.2. engines node 22. The lockfile still pins 3.1.2.",
    },
  ],
  gold: {
    facts: [
      { attr: "err", val: "ERR_LEGACY_HANDSHAKE" },
      { attr: "pkg_ver", val: "3.1.2" },
      { attr: "pkg_latest", val: "3.4.1" },
      { attr: "handshake", val: "v2_default" },
    ],
    contradictions: [
      { attr: "handshake", a: "v2_default", b: "legacy_true" },
    ],
    pruned: [
      { attr: "handshake", val: "legacy_true", why: "stale" },
    ],
    gaps: [],
  },
};
