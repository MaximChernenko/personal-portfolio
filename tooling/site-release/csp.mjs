// Option-B CSP for the static site (V1, AD-17; delivered on the real host by
// story 9.15): an early meta CSP in every HTML file, directly after the
// charset meta and before every script, holding the SHA-256 hash of each of
// that file's inline scripts, with no 'unsafe-inline'. `frame-ancestors`
// cannot be carried by a meta CSP, so the host sends it as a header
// (HEADER_ONLY_POLICY, in `_headers`). The same functions build the release
// (./release.mjs) and the local emulation the site specs run against
// (e2e/support/static-host.mjs), so both carry one policy. Ported from V1's
// csp/generate.mjs (story 6.6).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const CHARSET = '<meta charSet="utf-8"/>';
export const META_CSP_PREFIX =
  '<meta http-equiv="Content-Security-Policy" content="';

/** The directive a meta CSP cannot carry; the host sends it as a header. */
export const HEADER_ONLY_POLICY = "frame-ancestors 'none'";

/** V1's option-B policy for one page, from its inline-script hashes. */
export function policy(hashes) {
  return [
    "default-src 'self'",
    ["script-src 'self'", ...hashes.map((hash) => `'${hash}'`)].join(" "),
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ");
}

const SCRIPT_RE = /<script\b([^>]*)>([\s\S]*?)<\/script>/g;

/** The text of every inline script a CSP must allow (no src, not JSON data). */
export function inlineScripts(html) {
  const scripts = [];
  for (const [, attributes, text] of html.matchAll(SCRIPT_RE)) {
    if (/\bsrc=/.test(attributes)) continue;
    if (/\btype="application\/(ld\+)?json"/.test(attributes)) continue;
    scripts.push(text);
  }
  return scripts;
}

export function sha256(text) {
  const digest = crypto.createHash("sha256").update(text, "utf8").digest();
  return `sha256-${digest.toString("base64")}`;
}

/** Every HTML file under `dir`, relative, outside `_next/`, sorted. */
export function htmlFiles(dir, rel = "") {
  const files = [];
  for (const entry of fs.readdirSync(path.join(dir, rel), {
    withFileTypes: true,
  })) {
    const file = path.posix.join(rel, entry.name);
    if (entry.isDirectory()) {
      if (file !== "_next") files.push(...htmlFiles(dir, file));
    } else if (entry.name.endsWith(".html")) {
      files.push(file);
    }
  }
  return files.sort();
}

/**
 * `html` with its meta CSP inserted after the charset meta. Throws when the
 * file already holds a CSP (the export never does), has no single charset
 * meta, or a script would precede the policy. `name` only labels errors.
 */
export function withMetaCsp(html, name) {
  if (html.includes(META_CSP_PREFIX)) {
    throw new Error(`${name} already holds a CSP: the export never does.`);
  }
  const at = html.indexOf(CHARSET);
  if (at === -1 || at !== html.lastIndexOf(CHARSET)) {
    throw new Error(`${name}: expected exactly one charset meta`);
  }
  const meta = `${META_CSP_PREFIX}${policy(inlineScripts(html).map(sha256))}"/>`;
  const out = html.replace(CHARSET, `${CHARSET}${meta}`);
  const firstScript = out.indexOf("<script");
  if (firstScript !== -1 && out.indexOf(META_CSP_PREFIX) > firstScript) {
    throw new Error(`${name}: the meta CSP does not precede every script`);
  }
  return out;
}

/** Inserts the meta CSP into every HTML file under `dir`, in place. */
export function applyOptionB(dir) {
  const files = htmlFiles(dir);
  for (const file of files) {
    const abs = path.join(dir, file);
    fs.writeFileSync(abs, withMetaCsp(fs.readFileSync(abs, "utf8"), file));
  }
  return files;
}
