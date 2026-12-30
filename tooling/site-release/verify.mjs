// The Verify gates of a site release (story 9.15; AD-12, AD-20, AD-24). The
// build job runs all but the last (--static) before the release is encrypted
// and uploaded; gate 5 needs a browser and runs locally only (Owner Decision
// 2026-12-22):
// 1. internal links: every root-relative or relative address in an href, src
//    or srcset of every HTML file resolves to a file of the release (AD-8
//    trailing-slash routes to <dir>/index.html). With it, the images the other
//    way round (story 15.2): every file under the release's top-level media/
//    is a WebP variant by its name and some page shows it; the CV (story
//    20.3): a PDF that a page links and that has its own response headers, or
//    none of the three; and Cloudflare Pages' limits on files;
// 2. SEO (story 18.1, ./seo.mjs): canonical and alternate links, link preview
//    images, and the sitemap, robots.txt and the noindex header in agreement;
// 3. JavaScript budget (story 19.2; AD-17, NFR-PERF-4): the scripts a page
//    loads from the start, gzip level 6, against the approved limit. Page
//    speed itself needs a browser: tooling/lighthouse.mjs, by hand;
// 4. public-safety scan: no Owner-only field marker (a serialized key such as
//    "ndaSensitive":) and no anonymized-name denylist entry, in any text file.
//    It cannot read a PDF: what the CV says is the Owner's to check, and the
//    output says so whenever there is one;
// 5. accessibility baseline: axe (the product's tags, serious and critical
//    block, e2e/support/axe.ts) on every page, each 404 body requested at an
//    unknown path of its locale, served with V1's host rules, on a dark
//    system and again, colours only, on a light one (story 17.1); a wrong
//    status, theme, a CSP violation or a page error blocks too.
//
//   node tooling/site-release/verify.mjs --dir <release>
//     [--static | --browser <engine>] [--show-paths]
//
// --static runs everything but gate 5, without a browser: CI's form. --browser
// is chromium (default), firefox or webkit, for gate 5.
//
// The denylist comes from the environment variable SITE_SCAN_DENYLIST, one
// entry per line (the build environment's secret). A deployment, which names
// its environment in DEPLOY_ENVIRONMENT (deploy-site.yml), fails without an
// entry; a local run or CI's dry run does not need the secret. CI logs are
// public (AD-22): findings name a file by its number in the sorted file list
// and a term by its number, never a path or a term; --show-paths is for a
// local run only.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import {
  CV_PATH,
  PROFILE_OWNER_ONLY_KEYS,
  PROJECT_FIELDS,
  projectRenderModelSchema,
} from "@portfolio/contracts";
import { htmlFiles } from "./csp.mjs";
import { checkSeo } from "./seo.mjs";
import { createStaticHost } from "./static-host.mjs";

const TEXT = /\.(?:html|txt|json|js|mjs|css|xml|svg|webmanifest|map)$/i;

/** Every file under `dir`, relative, sorted. */
export function allFiles(dir, rel = "") {
  const files = [];
  for (const entry of fs.readdirSync(path.join(dir, rel), {
    withFileTypes: true,
  })) {
    const file = path.posix.join(rel, entry.name);
    if (entry.isDirectory()) files.push(...allFiles(dir, file));
    else files.push(file);
  }
  return files.sort();
}

const HREF = /\shref="([^"]*)"/g;
const SRC = /\ssrc="([^"]*)"/g;
// React writes `srcSet`; HTML names have no case. `imagesrcset` is a preload's.
const SRCSET = /\s(?:image)?srcset="([^"]*)"/gi;

const values = (html, pattern) =>
  [...html.matchAll(pattern)].map(([, value]) => value);

/** Every address a page loads: its `src` and `srcset` attributes. */
export function loadedAddresses(html) {
  return [
    ...values(html, SRC),
    ...values(html, SRCSET).flatMap((value) =>
      value
        .split(",")
        .map((candidate) => candidate.trim().split(/\s+/)[0])
        .filter((ref) => ref !== ""),
    ),
  ];
}

/** Whether `ref`, found in release file `from`, resolves to a file. */
export function resolves(dir, from, ref) {
  const clean = ref.split("#")[0].split("?")[0];
  if (clean === "") return true;
  const base = `/${path.posix.dirname(from)}/`.replace(/^\/\.\//, "/");
  let target;
  try {
    target = decodeURIComponent(new URL(clean, `http://site${base}`).pathname);
  } catch {
    return false;
  }
  const candidates = target.endsWith("/")
    ? [path.join(dir, target, "index.html")]
    : [path.join(dir, target), path.join(dir, target, "index.html")];
  return candidates.some((c) => fs.existsSync(c) && fs.statSync(c).isFile());
}

/** Gate 1. Returns { checked, findings: [{ file, detail }] }. */
export function checkLinks(dir) {
  const findings = [];
  let checked = 0;
  for (const file of htmlFiles(dir)) {
    const html = fs.readFileSync(path.join(dir, file), "utf8");
    for (const ref of [...values(html, HREF), ...loadedAddresses(html)]) {
      // External, protocol-relative, fragment-only and data: references.
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref)) continue;
      checked += 1;
      if (!resolves(dir, file, ref)) {
        findings.push({ file, detail: "broken internal link" });
      }
    }
  }
  if (checked === 0) {
    findings.push({ file: ".", detail: "no internal link: not a built site" });
  }
  return { checked, findings };
}

/** A release's media file: `<sha256 of the master>/<width>.webp` (AD-16). */
const MEDIA_FILE = /^media\/[0-9a-f]{64}\/[1-9][0-9]*\.webp$/;

/**
 * The images, from the files' side (story 15.2); `checkLinks` checks that a
 * page's image has its file. Only the top-level `media/` is checked: fonts and
 * icons live in `_next/static/media/`. Returns { files, bytes, findings }.
 */
export function checkMedia(dir) {
  const shown = new Set(
    htmlFiles(dir).flatMap((file) =>
      loadedAddresses(fs.readFileSync(path.join(dir, file), "utf8")),
    ),
  );
  const files = allFiles(dir).filter((file) => file.startsWith("media/"));
  const findings = [];
  let bytes = 0;
  for (const file of files) {
    bytes += fs.statSync(path.join(dir, file)).size;
    if (!MEDIA_FILE.test(file)) {
      findings.push({ file, detail: "not an image variant's name" });
    } else if (!shown.has(`/${file}`)) {
      findings.push({ file, detail: "an image no page shows" });
    }
  }
  return { files: files.length, bytes, findings };
}

/** The CV's `_headers` rule (./release.mjs), up to its next rule. */
const CV_RULE = new RegExp(
  `^${CV_PATH.replace(".", "\\.")}\n((?: +.*\n)+)`,
  "m",
);

/**
 * The CV (story 20.3): the file, a link to it and its rule in `_headers`,
 * together or not at all. Returns { bytes, findings }; `bytes` is 0 without.
 */
export function checkCv(dir) {
  const file = CV_PATH.slice(1);
  const findings = [];
  const linking = htmlFiles(dir).filter((page) =>
    values(fs.readFileSync(path.join(dir, page), "utf8"), HREF).includes(
      CV_PATH,
    ),
  );
  const headers = path.join(dir, "_headers");
  const rule = fs.existsSync(headers)
    ? CV_RULE.exec(fs.readFileSync(headers, "utf8"))?.[1]
    : undefined;
  if (!fs.existsSync(path.join(dir, file))) {
    // A link without the file is gate 1's.
    if (rule !== undefined) {
      findings.push({
        file: "_headers",
        detail: "a rule for a CV that is not",
      });
    }
    return { bytes: 0, findings };
  }
  const content = fs.readFileSync(path.join(dir, file));
  if (content.toString("latin1", 0, 5) !== "%PDF-") {
    findings.push({ file, detail: "not a PDF" });
  }
  if (linking.length === 0) {
    findings.push({ file, detail: "a CV no page links to" });
  }
  if (
    rule === undefined ||
    !/Content-Disposition: attachment; filename="[\w-]+\.pdf"\n/.test(rule) ||
    !/Cache-Control: public, max-age=0, must-revalidate\n/.test(rule)
  ) {
    findings.push({ file, detail: "a CV without its own response headers" });
  }
  return { bytes: content.length, findings };
}

/** Cloudflare Pages' limits on the Free plan (read 2026-12-23). */
export const PAGES_LIMITS = { files: 20_000, bytes: 25 * 1_024 * 1_024 };

/** The host's limits, by name, before an upload would fail on them. */
export function checkLimits(dir, limits = PAGES_LIMITS) {
  const files = allFiles(dir);
  const findings = files
    .filter((file) => fs.statSync(path.join(dir, file)).size > limits.bytes)
    .map((file) => ({
      file,
      detail: `larger than the Pages limit of ${limits.bytes} bytes per file`,
    }));
  if (files.length > limits.files) {
    findings.push({
      file: ".",
      detail: `${files.length} files, over the Pages limit of ${limits.files}`,
    });
  }
  return { files: files.length, findings };
}

/**
 * The most JavaScript a page may load from the start: external scripts,
 * gzip level 6 over the files (Owner, 2026-11-28; AD-17 Results). A Next.js or
 * React upgrade reviews the framework's part before this number is raised.
 */
export const SCRIPT_BUDGET = 160_835;

const SCRIPT = /<script\b([^>]*)>/gi;

/** The release's scripts one page loads from the start, each once. */
export function initialScripts(html) {
  const sources = [...html.matchAll(SCRIPT)]
    .map(([, attributes]) => attributes)
    // Browsers with modules, the only supported ones, skip these.
    .filter((attributes) => !/\snomodule\b/i.test(attributes))
    .map((attributes) => /\ssrc="(\/[^"]*)"/.exec(attributes)?.[1])
    .filter((src) => src !== undefined);
  return [...new Set(sources.map((src) => src.split("?")[0]))];
}

/** Gate 3. Returns { pages, largest, findings }; a broken link is gate 1's. */
export function checkScripts(dir, budget = SCRIPT_BUDGET) {
  const sizes = new Map();
  const size = (src) => {
    if (!sizes.has(src)) {
      const file = path.join(dir, src);
      sizes.set(
        src,
        fs.existsSync(file)
          ? gzipSync(fs.readFileSync(file), { level: 6 }).length
          : 0,
      );
    }
    return sizes.get(src);
  };
  const files = htmlFiles(dir);
  const findings = [];
  let largest = 0;
  for (const file of files) {
    const bytes = initialScripts(
      fs.readFileSync(path.join(dir, file), "utf8"),
    ).reduce((sum, src) => sum + size(src), 0);
    largest = Math.max(largest, bytes);
    if (bytes > budget) {
      findings.push({
        file,
        detail: `${bytes} bytes of initial JavaScript (gzip), over the budget of ${budget}`,
      });
    }
  }
  if (largest === 0) {
    findings.push({ file: ".", detail: "no script found: nothing measured" });
  }
  return { pages: files.length, largest, findings };
}

/**
 * Owner-only field names that must never be serialized into public output
 * (AD-24): every Project field outside the public render model, the
 * Profile's Owner-only keys (story 13.3: an Experience entry's employer
 * name, Employer Disclosure, descriptor source and NDA flag), a media
 * asset's file name and upload time (story 15.2), an NDA approval and its
 * time (story 16.1), plus the Owner-only and
 * internal names of the data model in both spellings.
 */
export function ownerOnlyMarkers() {
  const publicKeys = new Set(Object.keys(projectRenderModelSchema.shape));
  const fields = Object.keys(PROJECT_FIELDS).filter(
    (name) => !publicKeys.has(name) && PROJECT_FIELDS[name].group !== "body",
  );
  const internal = [
    "governance",
    "ndaEffectiveSensitive",
    "nda_effective_sensitive",
    "nda_sensitive",
    "editVersion",
    "edit_version",
    "dbEpoch",
    "db_epoch",
    "workingCopy",
    "working_copy",
    "savedAt",
    "saved_at",
    "savedFrom",
    "saved_from",
    "ownerNotes",
    "owner_notes",
    "fileName",
    "file_name",
    "uploadedAt",
    "nda",
    "checklistVersion",
    "checklist_version",
    "confirmedAt",
    "confirmed_at",
  ];
  return [...new Set([...fields, ...PROFILE_OWNER_ONLY_KEYS, ...internal])];
}

/** A serialized key `name`: "name": in JSON or HTML, \"name\": in RSC data. */
function keyPattern(name) {
  return new RegExp(`\\\\?"${name}\\\\?"\\s*:`);
}

/**
 * Gate 4. `markers` are matched as serialized keys, `denylist` entries as
 * case-insensitive substrings. Returns { scanned, findings }; a finding names
 * the file and the term's number, never the term.
 */
export function scanFiles(dir, { markers, denylist }) {
  const patterns = markers.map(keyPattern);
  const needles = denylist.map((entry) => entry.toLowerCase());
  const findings = [];
  let scanned = 0;
  for (const file of allFiles(dir).filter((f) => TEXT.test(f))) {
    scanned += 1;
    const text = fs.readFileSync(path.join(dir, file), "utf8");
    patterns.forEach((pattern, index) => {
      if (pattern.test(text)) {
        findings.push({ file, detail: `Owner-only marker #${index}` });
      }
    });
    const lower = text.toLowerCase();
    needles.forEach((needle, index) => {
      if (lower.includes(needle)) {
        findings.push({ file, detail: `denylist entry #${index}` });
      }
    });
  }
  return { scanned, findings };
}

/** Denylist entries from SITE_SCAN_DENYLIST: one per line, blanks ignored. */
export function denylistFrom(value) {
  return (value ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/**
 * A deployment needs at least one effective entry: a missing, empty or blank
 * secret would otherwise pass a scan that looked for no name at all.
 */
export function checkDenylist(denylist, deployEnvironment) {
  return deployEnvironment && denylist.length === 0
    ? [
        {
          file: ".",
          detail:
            'SITE_SCAN_DENYLIST has no entry (missing, empty or blank lines only); see docs/operations.md "NDA-sensitive content"',
        },
      ]
    : [];
}

/** The URL and status the a11y gate requests for one HTML file. */
export function pageRequest(file) {
  const unknown = "__release-verify-unknown/";
  if (file === "404.html") return { route: `/${unknown}`, status: 404 };
  const notFound = /^([a-z]{2})\/404\.html$/.exec(file);
  if (notFound) return { route: `/${notFound[1]}/${unknown}`, status: 404 };
  if (file === "index.html") return { route: "/", status: 200 };
  if (file.endsWith("/index.html")) {
    return { route: `/${file.slice(0, -"index.html".length)}`, status: 200 };
  }
  return { route: `/${file}`, status: 200 };
}

// Source: e2e/support/axe.ts (story 1.8, AD-20).
const AXE_TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
  "best-practice",
];
const BLOCKING_IMPACTS = new Set(["serious", "critical"]);
// The rules whose result depends on the theme.
const COLOUR_RULES = ["color-contrast", "link-in-text-block"];

export const BROWSERS = ["chromium", "firefox", "webkit"];

/** Gate 5, on one Playwright engine. Returns { pages, findings }. */
export async function checkPages(dir, engine = "chromium") {
  if (!BROWSERS.includes(engine)) {
    throw new Error(`--browser must be one of ${BROWSERS.join(", ")}`);
  }
  const playwright = await import("@playwright/test");
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  const server = createStaticHost(dir);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await playwright[engine].launch();
  const files = htmlFiles(dir);
  const findings = [];
  try {
    for (const file of files) {
      const { route, status } = pageRequest(file);
      const problems = [];
      for (const theme of ["dark", "light"]) {
        const context = await browser.newContext({ colorScheme: theme });
        const page = await context.newPage();
        page.on("console", (message) => {
          if (/content.security.policy/i.test(message.text())) {
            problems.push("CSP violation");
          }
        });
        page.on("pageerror", () => problems.push("page error"));
        // Playwright's errors quote the URL, which can hold a slug: a failure
        // becomes a generic finding against the file number.
        try {
          const response = await page.goto(origin + route, {
            waitUntil: "load",
          });
          if (response?.status() !== status) {
            problems.push(`HTTP ${response?.status()}, expected ${status}`);
          }
          const shown = await page.locator("html").getAttribute("data-theme");
          if (shown !== theme)
            problems.push(`not ${theme} on a ${theme} system`);
          const axe = new AxeBuilder({ page });
          const results = await (
            theme === "dark"
              ? axe.withTags(AXE_TAGS)
              : axe.withRules(COLOUR_RULES)
          ).analyze();
          for (const violation of results.violations) {
            if (BLOCKING_IMPACTS.has(violation.impact ?? "")) {
              problems.push(
                `axe [${violation.impact}] ${violation.id} (${theme})`,
              );
            }
          }
        } catch {
          problems.push("navigation or analysis failed");
        }
        await context.close();
      }
      for (const detail of new Set(problems)) findings.push({ file, detail });
    }
  } finally {
    await browser.close();
    server.close();
  }
  return { pages: files.length, findings };
}

/** One line per finding, the file named by number unless `showPaths`. */
export function report(gate, findings, files, showPaths) {
  return findings.map(({ file, detail }) => {
    const name =
      showPaths || file === "." ? file : `file #${files.indexOf(file)}`;
    return `${gate}: ${name}: ${detail}`;
  });
}

async function main() {
  const { values } = parseArgs({
    options: {
      dir: { type: "string" },
      browser: { type: "string", default: "chromium" },
      static: { type: "boolean", default: false },
      "show-paths": { type: "boolean", default: false },
    },
  });
  if (!values.dir) throw new Error("--dir is required");
  const dir = path.resolve(values.dir);
  const files = allFiles(dir);
  const show = values["show-paths"];
  const lines = [];

  const links = checkLinks(dir);
  console.log(`links: ${links.checked} internal references checked`);
  lines.push(...report("links", links.findings, files, show));

  const media = checkMedia(dir);
  console.log(
    `images: ${media.files} files, ${(media.bytes / 1_048_576).toFixed(2)} MiB`,
  );
  lines.push(...report("images", media.findings, files, show));

  const cv = checkCv(dir);
  console.log(
    cv.bytes === 0 ? "CV: none" : `CV: ${(cv.bytes / 1_024).toFixed(0)} KiB`,
  );
  lines.push(...report("CV", cv.findings, files, show));

  const limits = checkLimits(dir);
  console.log(`limits: ${limits.files} files in the release`);
  lines.push(...report("limits", limits.findings, files, show));

  const seo = checkSeo(dir);
  console.log(
    `seo: ${seo.pages} pages, ${seo.listed} in the sitemap, ${seo.indexable ? "indexable" : "noindex"}`,
  );
  lines.push(...report("seo", seo.findings, files, show));

  const scripts = checkScripts(dir);
  console.log(
    `scripts: ${scripts.largest} bytes at most on one page (gzip), budget ${SCRIPT_BUDGET}`,
  );
  lines.push(...report("scripts", scripts.findings, files, show));

  const markers = ownerOnlyMarkers();
  const denylist = denylistFrom(process.env.SITE_SCAN_DENYLIST);
  const scan = scanFiles(dir, { markers, denylist });
  console.log(
    `scan: ${scan.scanned} text files, ${markers.length} Owner-only markers, ${denylist.length} denylist entries`,
  );
  if (cv.bytes > 0) {
    console.log(
      "scan: the CV is not read (a PDF): its text and properties are the Owner's to check",
    );
  }
  lines.push(
    ...report(
      "scan",
      [
        ...checkDenylist(denylist, process.env.DEPLOY_ENVIRONMENT),
        ...scan.findings,
      ],
      files,
      show,
    ),
  );

  if (values.static) {
    console.log("pages: not checked (--static)");
  } else {
    const pages = await checkPages(dir, values.browser);
    console.log(
      `pages: ${pages.pages} pages checked on ${values.browser} (axe in both themes, status, CSP)`,
    );
    lines.push(...report("pages", pages.findings, files, show));
  }

  if (lines.length > 0) {
    for (const line of lines) console.error(line);
    throw new Error(`${lines.length} finding(s): the release is not uploaded`);
  }
  console.log(
    `verify: ${values.static ? "links, images, CV, limits, SEO, script budget and public-safety gates" : "all gates"} passed`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    // An unexpected error can quote a path; it is shown only with
    // --show-paths (a local run).
    const detail = error instanceof Error ? error.message : String(error);
    const local = process.argv.includes("--show-paths");
    const known = detail.endsWith("the release is not uploaded");
    console.error(
      `verify: ${local || known ? detail : "failed (details withheld; rerun locally with --show-paths)"}`,
    );
    process.exit(1);
  });
}
