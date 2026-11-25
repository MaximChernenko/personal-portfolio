// CSP variant generator for the three AD-17 delivery options (plus controls).
//
//   node csp/generate.mjs --option <none|A|B|C|C0> --out <dir> [--release R1|R2|R3]
//        [--host netlify|cloudflare-pages] [--rules-404]
//   node csp/generate.mjs --measure <export dir>      (sizes only, writes nothing)
//
// none  control: no CSP at all (inline head scripts, releases/<release>)
// A     per-page hash CSP in host headers (releases/<release>)
// B     early meta CSP inserted first in <head>, header-only directives stay
//       in a header (releases/<release>)
// C     externalized head scripts + per-page hash header for Next's own
//       inline scripts (releases/<release>-external)
// C0    externalized head scripts + script-src 'self' only, no hashes
//       (releases/<release>-external); expected to show violations
//
// Every option except "none" also sends `frame-ancestors 'none'` on /*, the
// header-only part, so 404 bodies and non-HTML files carry it as well.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { hostLimits } from "./limits.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const OPTIONS = {
  none: { external: false, delivery: "none" },
  A: { external: false, delivery: "header-per-page" },
  B: { external: false, delivery: "meta" },
  C: { external: true, delivery: "header-per-page" },
  C0: { external: true, delivery: "header-self-only" },
};

const BASE = [
  "default-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
];
const HEADER_ONLY = "frame-ancestors 'none'";

export function policy(hashes, { header }) {
  const scriptSrc = ["script-src 'self'", ...hashes.map((h) => `'${h}'`)].join(" ");
  const parts = [BASE[0], scriptSrc, ...BASE.slice(1)];
  if (header) parts.push(HEADER_ONLY);
  return parts.join("; ");
}

const SCRIPT_RE = /<script\b([^>]*)>([\s\S]*?)<\/script>/g;

export function inlineScripts(html) {
  const out = [];
  for (const m of html.matchAll(SCRIPT_RE)) {
    if (/\bsrc=/.test(m[1])) continue;
    if (/\btype="application\/(ld\+)?json"/.test(m[1])) continue;
    out.push(m[2]);
  }
  return out;
}

export const sha256 = (text) =>
  `sha256-${crypto.createHash("sha256").update(text, "utf8").digest("base64")}`;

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

// The request path a host serves an HTML file at. 404 bodies have none: they
// are served for unknown paths, so path-based header rules cannot target them.
function requestPath(file) {
  if (file === "index.html") return "/";
  if (file.endsWith("/index.html")) return `/${file.slice(0, -"index.html".length)}`;
  return null;
}

export function measure(dir) {
  return htmlFiles(dir).map((file) => {
    const scripts = inlineScripts(fs.readFileSync(path.join(dir, file), "utf8"));
    const hashes = scripts.map(sha256);
    return {
      file,
      path: requestPath(file),
      inlineScripts: scripts.length,
      headerPolicyChars: `Content-Security-Policy: ${policy(hashes, { header: true })}`.length,
    };
  });
}

function limitCheck(rules, maxLine) {
  return Object.fromEntries(
    Object.entries(hostLimits).map(([host, l]) => [
      host,
      {
        rules: rules,
        maxHeaderRules: l.maxHeaderRules,
        rulesWithinLimit: l.maxHeaderRules === null ? "undocumented" : rules <= l.maxHeaderRules,
        maxLineChars: maxLine,
        maxHeaderLineChars: l.maxHeaderLineChars,
        lineWithinLimit: l.maxHeaderLineChars === null ? "undocumented" : maxLine <= l.maxHeaderLineChars,
      },
    ]),
  );
}

export function generate(option, outDir, host, release = "R1", rules404 = false) {
  const spec = OPTIONS[option];
  if (!spec) throw new Error(`Unknown option ${option}`);
  const source = spec.external ? `${release}-external` : release;
  const src = path.join(root, "releases", source);
  if (!fs.existsSync(path.join(src, "version.json"))) {
    throw new Error(
      `Missing ${path.relative(root, src)}: run RELEASE=${release} pnpm build` +
        (spec.external ? " with HEAD_SCRIPTS=external" : ""),
    );
  }
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.cpSync(src, outDir, { recursive: true });

  const pages = [];
  const rules = [];
  for (const file of htmlFiles(outDir)) {
    const abs = path.join(outDir, file);
    let html = fs.readFileSync(abs, "utf8");
    const hashes = inlineScripts(html).map(sha256);
    const reqPath = requestPath(file);
    let scriptPolicy = "none";
    let policyChars = 0;
    if (spec.delivery === "meta") {
      const content = policy(hashes, { header: false });
      const marker = '<meta charSet="utf-8"/>';
      if (!html.includes(marker)) throw new Error(`${file}: no charset meta to anchor the CSP meta`);
      html = html.replace(marker, `${marker}<meta http-equiv="Content-Security-Policy" content="${content}"/>`);
      fs.writeFileSync(abs, html);
      scriptPolicy = "meta";
      policyChars = content.length;
    } else if (spec.delivery === "header-per-page" && (reqPath || rules404)) {
      // With --rules-404 the 404 bodies get a rule at their own file path
      // (/en/404.html), to observe whether a host applies it to unknown URLs.
      const value = policy(hashes, { header: true });
      rules.push([reqPath ?? `/${file}`, [`Content-Security-Policy: ${value}`]]);
      scriptPolicy = reqPath ? "header" : "header-at-file-path";
      policyChars = value.length;
    } else if (spec.delivery === "header-self-only") {
      scriptPolicy = "header-self-only";
    }
    pages.push({ file, path: reqPath, inlineScripts: hashes.length, scriptPolicy, policyChars });
  }
  if (spec.delivery === "header-self-only") {
    rules.unshift(["/*", [`Content-Security-Policy: ${policy([], { header: true })}`]]);
  } else if (spec.delivery !== "none") {
    rules.unshift(["/*", [`Content-Security-Policy: ${HEADER_ONLY}`]]);
  }

  const base = fs.readFileSync(path.join(root, "hosts", "_headers"), "utf8").trimEnd();
  const generated = rules.map(([p, lines]) => [p, ...lines.map((l) => `  ${l}`)].join("\n"));
  const headersText = [base, `# --- CSP option ${option} (generated) ---`, ...generated].join("\n\n") + "\n";
  fs.writeFileSync(path.join(outDir, "_headers"), headersText);
  if (host === "netlify") {
    fs.copyFileSync(path.join(root, "hosts", "netlify", "_redirects"), path.join(outDir, "_redirects"));
  }

  const ruleLines = headersText.split("\n").filter((l) => l.trim() && !l.startsWith("#"));
  const ruleCount = ruleLines.filter((l) => !/^\s/.test(l)).length;
  const maxLine = Math.max(...ruleLines.map((l) => l.trim().length));
  const report = {
    option,
    source,
    delivery: spec.delivery,
    pages,
    headersFile: { bytes: Buffer.byteLength(headersText), rules: ruleCount, maxLineChars: maxLine },
    limits: limitCheck(ruleCount, maxLine),
  };
  // A host deploy dir must not publish the report; keep it beside the dir.
  const reportFile = host ? `${outDir}-csp-report.json` : path.join(outDir, "csp-report.json");
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + "\n");
  return report;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      option: { type: "string" },
      out: { type: "string" },
      host: { type: "string" },
      release: { type: "string", default: "R1" },
      measure: { type: "string" },
      "rules-404": { type: "boolean", default: false },
    },
  });
  if (values.measure) {
    console.log(JSON.stringify(measure(path.resolve(values.measure)), null, 2));
  } else {
    if (!values.option || !values.out) throw new Error("--option and --out are required");
    const report = generate(values.option, path.resolve(values.out), values.host, values.release, values["rules-404"]);
    console.log(JSON.stringify({ ...report, pages: undefined }, null, 2));
  }
}
