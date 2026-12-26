import { NextResponse } from "next/server";
import {
  CHEAP_SYSTEM,
  FRONTIER_SYSTEM,
  cheapRepairPrompt,
  cheapUserPrompt,
  frontierUserPrompt,
} from "@/protocol/prompts";
import { rawContext } from "@/protocol/pipeline";
import { runSieve } from "@/protocol/run";
import { validateSieve } from "@/protocol/validator";
import { computeMetrics } from "@/protocol/metrics";
import { parseSieve } from "@/protocol/parser";
import { synthesizeFromIr } from "@/protocol/synthesize";
import { runDeterministicSelfCheck, runModelSelfCheck, snapshotReport } from "@/protocol/loop";
import type { QueryInput, SieveResult, SourceInput } from "@/protocol/types";

export const runtime = "nodejs";

const ALLOWED_HOSTS = new Set([
  "api.openai.com",
  "api.groq.com",
  "openrouter.ai",
  "api.together.xyz",
  "api.fireworks.ai",
  "api.deepseek.com",
  "api.mistral.ai",
  "generativelanguage.googleapis.com",
]);

const hits = new Map<string, { n: number; t: number }>();

function rateLimit(ip: string): boolean {
  const now = Date.now();
  const cur = hits.get(ip);
  if (!cur || now - cur.t > 60_000) {
    hits.set(ip, { n: 1, t: now });
    return true;
  }
  if (cur.n >= 20) return false;
  cur.n += 1;
  return true;
}

function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

function allowedBase(baseUrl: string): URL | null {
  try {
    const u = new URL(baseUrl);
    if (u.protocol !== "https:") return null;
    if (!ALLOWED_HOSTS.has(u.hostname)) return null;
    return u;
  } catch {
    return null;
  }
}

async function chatComplete(opts: {
  baseUrl: string;
  apiKey: string;
  model: string;
  system: string;
  user: string;
}): Promise<string> {
  const base = allowedBase(opts.baseUrl);
  if (!base) throw new Error("endpoint_not_allowed");
  const url = new URL("chat/completions", base.href.endsWith("/") ? base.href : `${base.href}/`);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25_000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${opts.apiKey}`,
      },
      body: JSON.stringify({
        model: opts.model,
        temperature: 0,
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      throw new Error(`upstream_${res.status}`);
    }
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return json.choices?.[0]?.message?.content?.trim() ?? "";
  } finally {
    clearTimeout(timer);
  }
}

function sanitizeSources(raw: unknown): SourceInput[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 8) return null;
  const out: SourceInput[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return null;
    const s = item as Record<string, unknown>;
    if (typeof s.text !== "string" || s.text.length > 4000) return null;
    if (typeof s.title !== "string" || typeof s.url !== "string" || typeof s.date !== "string") return null;
    out.push({
      id: typeof s.id === "string" ? s.id.slice(0, 40) : undefined,
      kind: (typeof s.kind === "string" ? s.kind : "other") as SourceInput["kind"],
      title: s.title.slice(0, 160),
      url: s.url.slice(0, 240),
      date: s.date.slice(0, 10),
      text: s.text,
    });
  }
  return out;
}

function withIr(base: SieveResult, ir: string, selfCheck: SieveResult["selfCheck"]): SieveResult {
  const text = ir.endsWith("\n") ? ir : `${ir}\n`;
  const validation = validateSieve(text);
  const parsed = parseSieve(text);
  const document = parsed.document ?? base.document;
  const metrics = computeMetrics({
    raw: base.rawContext,
    prose: base.proseSummary,
    ir: text,
    document,
    gold: undefined,
    zeroProseScore: validation.zeroProseScore,
  });
  return {
    ...base,
    ir: text,
    document,
    validation,
    metrics,
    synthesis: synthesizeFromIr(base.query, document),
    selfCheck,
  };
}

export async function GET() {
  return NextResponse.json({
    name: "SieveIR",
    version: 1,
    wire: "zero-prose",
    modes: ["demo", "byok"],
    endpoints: [...ALLOWED_HOSTS],
    selfCheck: {
      axes: ["zero_prose", "referential_integrity", "logical_consistency", "grammar"],
      maxAttempts: 3,
    },
  });
}

export async function POST(req: Request) {
  if (!rateLimit(clientIp(req))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  const len = Number(req.headers.get("content-length") || "0");
  if (len > 64_000) {
    return NextResponse.json({ error: "payload_too_large" }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const query = typeof body.query === "string" ? body.query.slice(0, 500) : "";
  const sources = sanitizeSources(body.sources);
  if (!query || !sources) {
    return NextResponse.json({ error: "query_and_sources_required" }, { status: 400 });
  }

  const input: QueryInput = {
    query,
    qid: typeof body.qid === "string" ? body.qid.slice(0, 40) : undefined,
    asOf: typeof body.asOf === "string" ? body.asOf.slice(0, 10) : undefined,
    sources,
  };

  const mode = body.mode === "byok" ? "byok" : "demo";
  if (mode === "demo") {
    const demo = runSieve(input);
    if (typeof body.ir === "string") {
      const incoming = body.ir.slice(0, 32_000);
      if (body.repair === true) {
        const checked = runDeterministicSelfCheck(incoming, { repair: true });
        return NextResponse.json(withIr(demo, checked.ir, checked.report));
      }
      return NextResponse.json(withIr(demo, incoming, snapshotReport(incoming)));
    }
    return NextResponse.json(demo);
  }

  const cheap = body.cheap as Record<string, unknown> | undefined;
  const frontier = body.frontier as Record<string, unknown> | undefined;
  if (
    !cheap ||
    !frontier ||
    typeof cheap.apiKey !== "string" ||
    typeof cheap.baseUrl !== "string" ||
    typeof cheap.model !== "string" ||
    typeof frontier.apiKey !== "string" ||
    typeof frontier.baseUrl !== "string" ||
    typeof frontier.model !== "string"
  ) {
    return NextResponse.json({ error: "byok_fields_required" }, { status: 400 });
  }
  if (cheap.apiKey.length > 256 || frontier.apiKey.length > 256) {
    return NextResponse.json({ error: "key_too_long" }, { status: 400 });
  }

  const demo = runSieve(input);
  try {
    const cheapOut = await chatComplete({
      baseUrl: cheap.baseUrl,
      apiKey: cheap.apiKey,
      model: cheap.model.slice(0, 80),
      system: CHEAP_SYSTEM,
      user: cheapUserPrompt(query, rawContext(input)),
    });
    const looped = await runModelSelfCheck({
      initialIr: cheapOut,
      fallbackRepair: true,
      retry: async ({ previousIr, diagnostics }) => {
        return chatComplete({
          baseUrl: cheap.baseUrl as string,
          apiKey: cheap.apiKey as string,
          model: (cheap.model as string).slice(0, 80),
          system: CHEAP_SYSTEM,
          user: cheapRepairPrompt(query, previousIr, diagnostics),
        });
      },
    });

    let ir = looped.ir;
    let selfCheck = looped.report;
    let cheapFallback = false;
    if (!selfCheck.passed) {
      cheapFallback = true;
      ir = demo.ir;
      selfCheck = {
        ...demo.selfCheck,
        attempts: looped.report.attempts + 1,
        repairedIssues: looped.report.remainingIssues,
        remainingIssues: [],
        passed: true,
        trace: [
          ...looped.report.trace,
          {
            attempt: looped.report.attempts + 1,
            action: "demo_fallback",
            passed: true,
            ir: demo.ir,
            checks: demo.selfCheck.checks,
            issues: [],
          },
        ],
      };
    }

    const frontierOut = await chatComplete({
      baseUrl: frontier.baseUrl,
      apiKey: frontier.apiKey,
      model: frontier.model.slice(0, 80),
      system: FRONTIER_SYSTEM,
      user: frontierUserPrompt(query, ir),
    });
    const result = withIr({ ...demo, mode: "byok" }, ir, selfCheck);
    return NextResponse.json({
      ...result,
      mode: "byok",
      synthesis: {
        ...result.synthesis,
        answer: frontierOut || demo.synthesis.answer,
      },
      cheapFallback,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "byok_failed";
    return NextResponse.json({ error: message, fallback: demo }, { status: 502 });
  }
}
