export const MCP_MAX_REQUEST_BYTES = 128_000;
export const MCP_MAX_QUERY_CHARS = 2_000;
export const MCP_MAX_SOURCES = 50;
export const MCP_MAX_SOURCE_TEXT_CHARS = 8_000;
export const MCP_MAX_SOURCE_TITLE_CHARS = 160;
export const MCP_MAX_SOURCE_URL_CHARS = 240;
export const MCP_MAX_SOURCE_ID_CHARS = 40;
export const MCP_MAX_QID_CHARS = 40;
export const MCP_MAX_IR_CHARS = 64_000;
export const MCP_MAX_IR_RECORDS = 200;
export const MCP_MAX_JSON_DEPTH = 20;
export const MCP_MAX_JSON_KEYS = 256;
export const MCP_MAX_JSON_ARRAY = 256;

export const MCP_PROTOCOL_VERSIONS = [
  "2025-11-25",
  "2025-06-18",
  "2025-03-26",
  "2024-11-05",
] as const;

export const MCP_LATEST_PROTOCOL_VERSION = MCP_PROTOCOL_VERSIONS[0];

export const FORBIDDEN_OBJECT_KEYS = new Set(["__proto__", "constructor", "prototype"]);
