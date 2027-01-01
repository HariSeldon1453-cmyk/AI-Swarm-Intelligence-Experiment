import { runDeterministicSelfCheck } from "@/protocol/loop";
import { parseSieve } from "@/protocol/parser";
import { runSieve } from "@/protocol/run";
import { inspectSieve } from "@/protocol/selfcheck";
import { synthesizeFromIr } from "@/protocol/synthesize";
import type { SieveDocument } from "@/protocol/types";
import {
  assertIrRecordBound,
  asObject,
  McpInputError,
  readCompileInput,
  readIr,
  readOptionalQuery,
  readQuery,
  sanitizeMcpSources,
} from "./sanitize";

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface McpToolResult {
  content: Array<{ type: "text"; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

const SOURCE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "url", "date", "text"],
  properties: {
    id: { type: "string", maxLength: 40, description: "Optional source identifier." },
    kind: {
      type: "string",
      enum: [
        "filing",
        "transcript",
        "docs",
        "changelog",
        "news",
        "issue",
        "forum",
        "blog",
        "social",
        "handbook",
        "rag",
        "other",
      ],
      description: "Source kind. Defaults to other.",
    },
    title: { type: "string", maxLength: 160 },
    url: { type: "string", maxLength: 240, description: "HTTP or HTTPS URL." },
    date: { type: "string", description: "Calendar date YYYY-MM-DD." },
    text: { type: "string", maxLength: 8000, description: "Raw source snippet." },
  },
} as const;

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: "sieve_compile",
    description:
      "Compile a query and raw sources into SieveIR v1 typed records and return the IR plus compression metrics. Zero API keys.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["query", "sources"],
      properties: {
        query: { type: "string", maxLength: 2000, description: "User query to compile against." },
        sources: {
          type: "array",
          minItems: 1,
          maxItems: 50,
          items: SOURCE_SCHEMA,
          description: "Raw retrieved sources.",
        },
        qid: { type: "string", maxLength: 40, description: "Optional query atom." },
        asOf: { type: "string", description: "Optional as-of date YYYY-MM-DD." },
      },
    },
  },
  {
    name: "sieve_selfcheck",
    description:
      "Run the 4-axis SieveIR self-check and deterministic repair loop (up to 3 rounds) on an existing IR payload.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["ir"],
      properties: {
        ir: { type: "string", description: "Existing SieveIR document." },
        query: { type: "string", maxLength: 2000, description: "Optional original query." },
        sources: {
          type: "array",
          maxItems: 50,
          items: SOURCE_SCHEMA,
          description: "Optional original sources. Not required by the deterministic checker.",
        },
      },
    },
  },
  {
    name: "sieve_synthesize",
    description:
      "Synthesize an answer strictly from verified SieveIR records, including conflicts, gaps, and provenance.",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["query", "ir"],
      properties: {
        query: { type: "string", maxLength: 2000 },
        ir: { type: "string", description: "Verified SieveIR document." },
      },
    },
  },
];

function textResult(payload: Record<string, unknown>, isError = false): McpToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(payload) }],
    structuredContent: payload,
    isError,
  };
}

function errorResult(message: string): McpToolResult {
  return textResult({ error: message }, true);
}

function provenanceOf(document: SieveDocument): Array<Record<string, string>> {
  return document.interns.map((entry) => ({
    ref: entry.ref,
    k: entry.k,
    t: entry.t,
    d: entry.d ?? "",
    host: entry.host ?? "",
  }));
}

function boundParsedIr(ir: string): SieveDocument | null {
  const parsed = parseSieve(ir);
  if (parsed.document) {
    assertIrRecordBound(parsed.document.records.length, parsed.document.interns.length);
  }
  return parsed.document;
}

function compileTool(args: Record<string, unknown>): McpToolResult {
  const input = readCompileInput(args);
  const result = runSieve(input);
  return textResult({
    ir: result.ir,
    metrics: {
      rawTokens: result.metrics.rawTokens,
      proseTokens: result.metrics.proseTokens,
      sieveTokens: result.metrics.sieveTokens,
      compressionVsRaw: result.metrics.compressionVsRaw,
      compressionVsProse: result.metrics.compressionVsProse,
      zeroProseScore: result.metrics.zeroProseScore,
      contradictionsCaught: result.metrics.contradictionsCaught,
      errorsPruned: result.metrics.errorsPruned,
    },
    stats: result.stats,
    selfCheck: {
      passed: result.selfCheck.passed,
      attempts: result.selfCheck.attempts,
    },
  });
}

function selfcheckTool(args: Record<string, unknown>): McpToolResult {
  const ir = readIr(args.ir);
  readOptionalQuery(args.query);
  if (args.sources !== undefined) {
    sanitizeMcpSources(args.sources);
  }
  boundParsedIr(ir);
  const checked = runDeterministicSelfCheck(ir, { repair: true });
  boundParsedIr(checked.ir);
  return textResult({
    ir: checked.ir,
    report: checked.report,
  });
}

function synthesizeTool(args: Record<string, unknown>): McpToolResult {
  const query = readQuery(args.query);
  const ir = readIr(args.ir);
  const document = boundParsedIr(ir);
  if (!document) {
    return errorResult("ir could not be parsed as SieveIR");
  }
  const inspection = inspectSieve(ir);
  if (!inspection.passed) {
    return errorResult("ir failed self-check; run sieve_selfcheck before synthesis");
  }
  const synthesis = synthesizeFromIr(query, document);
  return textResult({
    answer: synthesis.answer,
    bullets: synthesis.bullets,
    confidence: synthesis.confidence,
    conflicts: synthesis.diff.reconciled,
    gaps: synthesis.diff.gaps,
    kept: synthesis.diff.kept,
    pruned: synthesis.diff.pruned,
    provenance: provenanceOf(document),
  });
}

export function callMcpTool(name: string, rawArgs: unknown): McpToolResult {
  try {
    const args = rawArgs === undefined ? {} : asObject(rawArgs, "arguments");
    switch (name) {
      case "sieve_compile":
        return compileTool(args);
      case "sieve_selfcheck":
        return selfcheckTool(args);
      case "sieve_synthesize":
        return synthesizeTool(args);
      default:
        throw new McpInputError(`Unknown tool: ${name}`);
    }
  } catch (err) {
    if (err instanceof McpInputError) {
      return errorResult(err.message);
    }
    return errorResult("Tool execution failed");
  }
}

export function isKnownTool(name: string): boolean {
  return MCP_TOOLS.some((tool) => tool.name === name);
}
