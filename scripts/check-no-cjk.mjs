#!/usr/bin/env node
import { execSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { extname } from "node:path";

const CJK_RE =
  /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef\u3400-\u4dbf\u2e80-\u2eff]/;

const SKIP_EXT = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".woff",
  ".woff2",
  ".ttf",
  ".otf",
  ".pdf",
  ".zip",
]);

function trackedFiles() {
  try {
    return execSync("git ls-files -z", { encoding: "buffer" })
      .toString("utf8")
      .split("\0")
      .filter(Boolean);
  } catch {
    return [];
  }
}

function isBinary(buf) {
  const n = Math.min(buf.length, 8000);
  for (let i = 0; i < n; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

const files = trackedFiles();
if (files.length === 0) {
  console.error("check-no-cjk: no tracked files found");
  process.exit(1);
}

const hits = [];
for (const file of files) {
  if (SKIP_EXT.has(extname(file).toLowerCase())) continue;
  let st;
  try {
    st = statSync(file);
  } catch {
    continue;
  }
  if (!st.isFile()) continue;
  const buf = readFileSync(file);
  if (isBinary(buf)) continue;
  const text = buf.toString("utf8");
  const lines = text.split(/\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = CJK_RE.exec(line);
    if (!match) continue;
    const col = match.index + 1;
    const cp = match[0].codePointAt(0)?.toString(16).toUpperCase();
    hits.push(`${file}:${i + 1}:${col}: U+${cp} ${JSON.stringify(match[0])}`);
  }
}

if (hits.length > 0) {
  console.error(`check-no-cjk: found ${hits.length} forbidden character(s)`);
  for (const hit of hits) console.error(hit);
  process.exit(1);
}

console.log(`check-no-cjk: scanned ${files.length} tracked files, none found`);
