import { SOURCE_KINDS } from "@/protocol/grammar";
import type { QueryInput, SourceInput, SourceKind } from "@/protocol/types";
import {
  FORBIDDEN_OBJECT_KEYS,
  MCP_MAX_IR_CHARS,
  MCP_MAX_IR_RECORDS,
  MCP_MAX_JSON_ARRAY,
  MCP_MAX_JSON_DEPTH,
  MCP_MAX_JSON_KEYS,
  MCP_MAX_QID_CHARS,
  MCP_MAX_QUERY_CHARS,
  MCP_MAX_SOURCE_ID_CHARS,
  MCP_MAX_SOURCE_TEXT_CHARS,
  MCP_MAX_SOURCE_TITLE_CHARS,
  MCP_MAX_SOURCE_URL_CHARS,
  MCP_MAX_SOURCES,
} from "./limits";

const SOURCE_KIND_SET = new Set<string>(SOURCE_KINDS);

export class McpInputError extends Error {
  readonly code: "invalid_params" | "limit_exceeded";

  constructor(message: string, code: "invalid_params" | "limit_exceeded" = "invalid_params") {
    super(message);
    this.name = "McpInputError";
    this.code = code;
  }
}

function isSourceKind(value: string): value is SourceKind {
  return SOURCE_KIND_SET.has(value);
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validSourceUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.hostname.length > 0 &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

export function assertSafeJson(value: unknown, depth = 0): void {
  if (depth > MCP_MAX_JSON_DEPTH) {
    throw new McpInputError("JSON payload is too deeply nested", "limit_exceeded");
  }
  if (value === null || typeof value !== "object") return;

  if (Array.isArray(value)) {
    if (value.length > MCP_MAX_JSON_ARRAY) {
      throw new McpInputError("JSON array exceeds the allowed length", "limit_exceeded");
    }
    for (const item of value) assertSafeJson(item, depth + 1);
    return;
  }

  const names = Object.getOwnPropertyNames(value);
  if (names.length > MCP_MAX_JSON_KEYS) {
    throw new McpInputError("JSON object has too many keys", "limit_exceeded");
  }
  for (const key of names) {
    if (FORBIDDEN_OBJECT_KEYS.has(key)) {
      throw new McpInputError("JSON payload contains a forbidden key");
    }
    assertSafeJson((value as Record<string, unknown>)[key], depth + 1);
  }
}

export function asObject(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new McpInputError(`${label} must be an object`);
  }
  return value as Record<string, unknown>;
}

export function readQuery(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new McpInputError("query must be a string");
  }
  const query = raw.trim();
  if (!query) {
    throw new McpInputError("query is required");
  }
  if (query.length > MCP_MAX_QUERY_CHARS) {
    throw new McpInputError("query exceeds the maximum length", "limit_exceeded");
  }
  return query;
}

export function readOptionalQuery(raw: unknown): string | undefined {
  if (raw === undefined) return undefined;
  return readQuery(raw);
}

export function readIr(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new McpInputError("ir must be a string");
  }
  if (!raw.trim()) {
    throw new McpInputError("ir is required");
  }
  if (raw.length > MCP_MAX_IR_CHARS) {
    throw new McpInputError("ir exceeds the maximum length", "limit_exceeded");
  }
  const lines = raw.replace(/\r\n/g, "\n").split("\n").filter((line) => line.trim().length > 0);
  if (lines.length > MCP_MAX_IR_RECORDS * 2) {
    throw new McpInputError("ir exceeds the maximum record count", "limit_exceeded");
  }
  return raw;
}

export function assertIrRecordBound(recordCount: number, internCount: number): void {
  if (recordCount > MCP_MAX_IR_RECORDS || internCount > MCP_MAX_IR_RECORDS) {
    throw new McpInputError("ir exceeds the maximum record count", "limit_exceeded");
  }
}

export function sanitizeMcpSources(raw: unknown): SourceInput[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new McpInputError("sources must be a non-empty array");
  }
  if (raw.length > MCP_MAX_SOURCES) {
    throw new McpInputError("sources exceeds the maximum count", "limit_exceeded");
  }

  const out: SourceInput[] = [];
  for (const item of raw) {
    const s = asObject(item, "source");
    if (typeof s.text !== "string" || typeof s.title !== "string" || typeof s.url !== "string" || typeof s.date !== "string") {
      throw new McpInputError("each source requires title, url, date, and text strings");
    }
    if (s.text.length > MCP_MAX_SOURCE_TEXT_CHARS) {
      throw new McpInputError("source text exceeds the maximum length", "limit_exceeded");
    }
    if (s.title.length > MCP_MAX_SOURCE_TITLE_CHARS) {
      throw new McpInputError("source title exceeds the maximum length", "limit_exceeded");
    }
    if (s.url.length > MCP_MAX_SOURCE_URL_CHARS) {
      throw new McpInputError("source url exceeds the maximum length", "limit_exceeded");
    }

    const kind = typeof s.kind === "string" ? s.kind : "other";
    const title = s.title.trim();
    const url = s.url;
    const date = s.date.slice(0, 10);
    if (!isSourceKind(kind) || !title || !validSourceUrl(url) || !validDate(date)) {
      throw new McpInputError("source kind, title, url, or date is invalid");
    }

    let id: string | undefined;
    if (s.id !== undefined) {
      if (typeof s.id !== "string") {
        throw new McpInputError("source id must be a string");
      }
      if (s.id.length > MCP_MAX_SOURCE_ID_CHARS) {
        throw new McpInputError("source id exceeds the maximum length", "limit_exceeded");
      }
      id = s.id;
    }

    out.push({
      id,
      kind,
      title,
      url,
      date,
      text: s.text,
    });
  }
  return out;
}

export function readCompileInput(args: Record<string, unknown>): QueryInput {
  const query = readQuery(args.query);
  const sources = sanitizeMcpSources(args.sources);
  const input: QueryInput = { query, sources };
  if (args.qid !== undefined) {
    if (typeof args.qid !== "string") throw new McpInputError("qid must be a string");
    if (args.qid.length > MCP_MAX_QID_CHARS) {
      throw new McpInputError("qid exceeds the maximum length", "limit_exceeded");
    }
    input.qid = args.qid;
  }
  if (args.asOf !== undefined) {
    if (typeof args.asOf !== "string" || !validDate(args.asOf.slice(0, 10))) {
      throw new McpInputError("asOf must be a YYYY-MM-DD date");
    }
    input.asOf = args.asOf.slice(0, 10);
  }
  return input;
}
