// Redaction check (AD-22) for the evidence record and the harness. Fails on
// anything that looks like an identifier or a credential: Cloudflare account
// ids (32 hex), deployment ids (UUIDs other than the all-zero probe id),
// *.pages.dev and *.cloudflareaccess.com hostnames (placeholders such as <site> are not hostnames),
// GitHub tokens, Cloudflare-token-like strings, e-mail addresses, and every
// term in the gitignored .state/redact-terms.json (the real project name,
// account id, scratch repository and owner login; written by the operator,
// never committed). Prints file:line and the pattern name, never the value.
//
//   node scripts/redact-check.mjs [extra files or dirs…]
//   default: the harness (minus .state/, .work/, node_modules/) and
//   ../v2-publish-visible.md when it exists
import fs from "node:fs";
import path from "node:path";
import { HARNESS, STATE_DIR, walk } from "../lib/common.mjs";

const evidence = path.join(HARNESS, "..", "v2-publish-visible.md");
const SKIP = /^(?:\.state|\.work|node_modules)(?:\/|$)/;
const PATTERNS = [
  ["account-id (32 hex)", /\b[0-9a-f]{32}\b/g],
  ["uuid", /\b(?!0{8}-0{4}-0{4}-0{4}-0{12})[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi],
  ["pages.dev hostname", /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.pages\.dev\b/gi],
  ["cloudflareaccess.com hostname", /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.cloudflareaccess\.com\b/gi],
  ["github token", /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/g],
  ["email", /\b[\w.+-]+@[\w-]+\.[\w.-]*[a-z]{2,}\b/gi],
];
// A Cloudflare API token is 40 URL-safe characters; a 40-hex string is a commit SHA, not a token.
const TOKENISH = /(?<![\w-])[A-Za-z0-9_-]{40}(?![\w-])/g;

const termsFile = path.join(STATE_DIR, "redact-terms.json");
const terms = fs.existsSync(termsFile) ? JSON.parse(fs.readFileSync(termsFile, "utf8")).filter((t) => typeof t === "string" && t.length >= 4) : [];

const targets = process.argv.slice(2).length ? process.argv.slice(2).map((p) => path.resolve(p)) : [HARNESS, ...(fs.existsSync(evidence) ? [evidence] : [])];
const files = targets.flatMap((t) =>
  fs.statSync(t).isDirectory() ? walk(t).filter((f) => !SKIP.test(f)).map((f) => path.join(t, f)) : [t],
);

const hits = [];
for (const file of files) {
  const lines = fs.readFileSync(file, "utf8").split("\n");
  lines.forEach((line, i) => {
    const where = `${path.relative(process.cwd(), file)}:${i + 1}`;
    for (const [name, re] of PATTERNS) {
      for (const _ of line.matchAll(re)) hits.push(`${where}: ${name}`);
    }
    for (const m of line.matchAll(TOKENISH)) {
      const v = m[0];
      if (/^[0-9a-f]{40}$/.test(v) || !/[A-Z]/.test(v) || !/[a-z]/.test(v) || !/[0-9]/.test(v)) continue;
      hits.push(`${where}: token-like string`);
    }
    for (const t of terms) if (line.includes(t)) hits.push(`${where}: redact-terms entry`);
  });
}
for (const h of hits) console.error(h);
console.log(`redact-check: ${files.length} files, ${terms.length} operator terms, ${hits.length} finding(s)`);
if (hits.length) process.exit(1);
