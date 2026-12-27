import type { SourceInput, SourceKind } from "@/protocol/types";
import { isIP } from "node:net";

export const MAX_REQUEST_BYTES = 64_000;
const SHARED_RATE_LIMIT_KEY = "shared-untrusted-proxy";

const SOURCE_KINDS = new Set<string>([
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
]);

function isSourceKind(value: string): value is SourceKind {
  return SOURCE_KINDS.has(value);
}

export function clientIp(req: Request, trustedProxyHops = process.env.SIEVE_TRUSTED_PROXY_HOPS): string {
  if (trustedProxyHops === undefined || !/^\d+$/.test(trustedProxyHops)) {
    return SHARED_RATE_LIMIT_KEY;
  }

  const hops = Number(trustedProxyHops);
  const forwarded = req.headers.get("x-forwarded-for");
  if (!Number.isSafeInteger(hops) || !forwarded) return SHARED_RATE_LIMIT_KEY;

  const chain = forwarded.split(",").map((address) => address.trim());
  if (chain.some((address) => isIP(address) === 0) || hops >= chain.length) {
    return SHARED_RATE_LIMIT_KEY;
  }
  return chain[chain.length - hops - 1];
}

export async function readJsonBody(
  req: Request,
): Promise<{ body: unknown } | { error: "payload_too_large" | "invalid_json" }> {
  const contentLength = Number(req.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    return { error: "payload_too_large" };
  }

  if (!req.body) return { error: "invalid_json" };

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REQUEST_BYTES) {
        void reader.cancel().catch(() => undefined);
        return { error: "payload_too_large" };
      }
      chunks.push(value);
    }
  } catch {
    return { error: "invalid_json" };
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return { body: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown };
  } catch {
    return { error: "invalid_json" };
  }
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

export function sanitizeSources(raw: unknown): SourceInput[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 8) return null;
  const out: SourceInput[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const s = item as Record<string, unknown>;
    if (
      typeof s.text !== "string" ||
      s.text.length > 4000 ||
      typeof s.title !== "string" ||
      typeof s.url !== "string" ||
      typeof s.date !== "string"
    ) {
      return null;
    }

    const kind = typeof s.kind === "string" ? s.kind : "other";
    const title = s.title.slice(0, 160);
    const url = s.url.slice(0, 240);
    const date = s.date.slice(0, 10);
    if (
      !isSourceKind(kind) ||
      !title.trim() ||
      !validSourceUrl(url) ||
      !validDate(date)
    ) {
      return null;
    }

    out.push({
      id: typeof s.id === "string" ? s.id.slice(0, 40) : undefined,
      kind,
      title,
      url,
      date,
      text: s.text,
    });
  }
  return out;
}
