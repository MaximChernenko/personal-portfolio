// SP-F3 variant preparation (LOCAL evidence only, disposable).
//
//   node prepare.mjs [--src <export dir>]     (default: apps/site/out)
//
// Copies the patched apps/site export (head-scripts.patch applied, then
// `pnpm --filter @portfolio/site build`) into the gitignored variants/:
// - variants/none: no CSP at all (control);
// - variants/B: option B, an early meta CSP with the per-file SHA-256 hashes
//   of every inline script, inserted directly after <meta charSet="utf-8"/>,
//   plus a `/*` `frame-ancestors 'none'` rule in `_headers` (header-only
//   directive).
// The policy text, the inline-script extraction and the hashing are V1's
// (`v1-harness/csp/generate.mjs`), imported unchanged.
//
// Local-server adaptation: V1's serve.mjs answers an unknown /en/* or /uk/*
// path with <locale>/404.html. The apps/site export has only the root
// 404.html (localized 404s belong to 6.6), so it is copied to en/404.html and
// uk/404.html in both variants. That matches Cloudflare Pages' documented
// nearest-404.html lookup, which falls back to the root file, and keeps the
// stored-locale redirect's destination (/uk/) answerable.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  inlineScripts,
  policy,
  sha256,
} from "../../../epic-publishing-hosting-validation/evidence/v1-harness/csp/generate.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../../../../..");
const CHARSET = '<meta charSet="utf-8"/>';
const META_PREFIX = '<meta http-equiv="Content-Security-Policy" content="';
export const VARIANTS = ["none", "B"];

function htmlFiles(dir, rel = "") {
  const files = [];
  for (const entry of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const p = path.posix.join(rel, entry.name);
    if (entry.isDirectory()) {
      if (p !== "_next") files.push(...htmlFiles(dir, p));
    } else if (entry.name.endsWith(".html")) files.push(p);
  }
  return files.sort();
}

function prepare(src) {
  const index = path.join(src, "index.html");
  if (!fs.existsSync(index)) throw new Error(`No export at ${src}: build apps/site first`);
  const indexHtml = fs.readFileSync(index, "utf8");
  if (!indexHtml.includes('<script id="spf3-theme">') || !indexHtml.includes('<script id="spf3-locale">')) {
    throw new Error(`${src} lacks the SP-F3 head scripts: apply head-scripts.patch, then rebuild apps/site`);
  }
  const reports = {};
  for (const variant of VARIANTS) {
    const out = path.join(here, "variants", variant);
    fs.rmSync(out, { recursive: true, force: true });
    fs.cpSync(src, out, { recursive: true });
    const copied404 = [];
    for (const locale of ["en", "uk"]) {
      const target = path.join(out, locale, "404.html");
      if (!fs.existsSync(target)) {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(path.join(out, "404.html"), target);
        copied404.push(`${locale}/404.html`);
      }
    }
    const pages = [];
    for (const file of htmlFiles(out)) {
      const abs = path.join(out, file);
      let html = fs.readFileSync(abs, "utf8");
      const scripts = inlineScripts(html);
      const row = { file, inlineScripts: scripts.length, headScripts: html.includes('<script id="spf3-theme">') };
      if (variant === "B") {
        const content = policy(scripts.map(sha256), { header: false });
        if (html.indexOf(CHARSET) === -1) throw new Error(`${variant}/${file}: no charset meta`);
        if (html.indexOf(CHARSET) !== html.lastIndexOf(CHARSET)) throw new Error(`${variant}/${file}: several charset metas`);
        html = html.replace(CHARSET, `${CHARSET}${META_PREFIX}${content}"/>`);
        // Self-check: the meta CSP immediately follows the charset meta and
        // precedes every <script>.
        const meta = html.indexOf(META_PREFIX);
        const firstScript = html.indexOf("<script");
        row.metaFollowsCharset = meta === html.indexOf(CHARSET) + CHARSET.length;
        row.metaBeforeScripts = firstScript === -1 || meta < firstScript;
        row.policyChars = content.length;
        if (!row.metaFollowsCharset || !row.metaBeforeScripts) throw new Error(`${variant}/${file}: meta CSP misplaced`);
        fs.writeFileSync(abs, html);
      }
      pages.push(row);
    }
    if (variant === "B") {
      fs.writeFileSync(path.join(out, "_headers"), "/*\n  Content-Security-Policy: frame-ancestors 'none'\n");
    }
    reports[variant] = { pages, copied404, headersFile: variant === "B" ? "/* frame-ancestors 'none'" : null };
    // Beside the variant dir, so the local server never serves it.
    fs.writeFileSync(path.join(here, "variants", `${variant}-report.json`), JSON.stringify(reports[variant], null, 2) + "\n");
  }
  return reports;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { src: { type: "string" } } });
  const src = path.resolve(values.src ?? path.join(repoRoot, "apps", "site", "out"));
  const reports = prepare(src);
  for (const [variant, r] of Object.entries(reports)) {
    console.log(
      `${variant}: ${r.pages.length} HTML files; inline scripts ${r.pages.map((p) => p.inlineScripts).join("/")}` +
        (variant === "B"
          ? `; meta CSP after charset ${r.pages.filter((p) => p.metaFollowsCharset).length}/${r.pages.length}` +
            `, before every script ${r.pages.filter((p) => p.metaBeforeScripts).length}/${r.pages.length}`
          : "") +
        (r.copied404.length ? `; copied root 404 to ${r.copied404.join(", ")}` : ""),
    );
  }
}
