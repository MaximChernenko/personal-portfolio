// Option-B CSP emulation for the site specs (story 6.6, Owner Decision 5):
// LOCAL and test-only, never host verification (4.4, 9.17, 9.13; approval in
// 2.11). Copies the built export to a gitignored directory and inserts V1's
// option-B policy as an early meta CSP into every HTML file, with the
// per-file SHA-256 hashes of its inline scripts and no 'unsafe-inline'. The
// export itself never carries a CSP: a source file that already holds one is
// refused. Ported from V1's csp/generate.mjs (`policy`, `inlineScripts`,
// `sha256`, meta insertion) without importing the disposable harness.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const CHARSET = '<meta charSet="utf-8"/>';
export const META_CSP_PREFIX =
  '<meta http-equiv="Content-Security-Policy" content="';

/** The directive a meta CSP cannot carry; the server sends it as a header. */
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

/** Every HTML file under `dir`, relative, outside `_next/`. */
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
 * Copies `src` to `dest` (replacing it) with the meta CSP directly after the
 * charset meta, before every script, in every HTML file.
 */
export function prepareOptionB(src, dest) {
  if (!fs.existsSync(path.join(src, "index.html"))) {
    throw new Error(`No export at ${src}: run \`pnpm build\` first.`);
  }
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(src, dest, { recursive: true });
  const files = htmlFiles(dest);
  for (const file of files) {
    const abs = path.join(dest, file);
    const html = fs.readFileSync(abs, "utf8");
    if (html.includes(META_CSP_PREFIX)) {
      throw new Error(
        `${src}/${file} already holds a CSP: the export never does.`,
      );
    }
    if (
      html.indexOf(CHARSET) === -1 ||
      html.indexOf(CHARSET) !== html.lastIndexOf(CHARSET)
    ) {
      throw new Error(`${file}: expected exactly one charset meta`);
    }
    const meta = `${META_CSP_PREFIX}${policy(inlineScripts(html).map(sha256))}"/>`;
    const out = html.replace(CHARSET, `${CHARSET}${meta}`);
    const firstScript = out.indexOf("<script");
    if (firstScript !== -1 && out.indexOf(META_CSP_PREFIX) > firstScript) {
      throw new Error(`${file}: the meta CSP does not precede every script`);
    }
    fs.writeFileSync(abs, out);
  }
  return files;
}
