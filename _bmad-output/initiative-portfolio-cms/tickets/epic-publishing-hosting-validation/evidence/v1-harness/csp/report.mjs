// Merges the CSP run into csp/results.json (committed, content-free) and prints
// a summary table per option and engine. Runs as the Playwright globalTeardown
// and can be re-run alone: node csp/report.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { hostLimits, READ_DATE } from "./limits.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const ENGINES = ["chromium", "firefox", "webkit"];

function readRows(engine, option) {
  const file = path.join(here, "results", engine, `${option}.jsonl`);
  if (!fs.existsSync(file)) return null;
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function summarize(rows) {
  const pages = rows.filter((r) => r.check === "page");
  const nav = rows.find((r) => r.check === "navigation");
  const redirect = rows.find((r) => r.check === "locale-redirect");
  const all = rows.flatMap((r) => r.violations);
  return {
    pages: pages.length,
    statusOk: pages.filter((r) => (r.notFound ? r.status === 404 : r.status === 200)).length,
    violations: all.length,
    violatedDirectives: [...new Set(all.map((v) => v.directive))],
    themePrePaint: pages.filter((r) => r.themePrePaint).length,
    hydrated: pages.filter((r) => r.hydrated).length,
    scriptPolicyCoverage: Object.fromEntries(pages.map((r) => [r.path, r.scriptPolicy])),
    metaBeforeScripts: pages.every((r) => r.metaBeforeScripts !== false),
    clientNavigation: nav ? nav.clientSide && nav.url === "/en/work/a/" : null,
    localeRedirect: redirect ? redirect.url === "/uk/" : null,
    fcpReported: pages.some((r) => r.fcp !== null),
  };
}

export default function report() {
  const options = JSON.parse(fs.readFileSync(path.join(here, "options.json"), "utf8"));
  const out = {
    evidenceClass: "LOCAL",
    note: "Local static server emulating documented host behaviour; says nothing about host-delivered headers.",
    run: new Date().toISOString().slice(0, 10),
    versions: {
      node: process.version,
      next: JSON.parse(fs.readFileSync(path.join(here, "..", "node_modules", "next", "package.json"), "utf8")).version,
      playwright: JSON.parse(
        fs.readFileSync(path.join(here, "..", "..", "..", "..", "..", "..", "..", "node_modules", "@playwright", "test", "package.json"), "utf8"),
      ).version,
    },
    hostLimits: { readDate: READ_DATE, ...hostLimits },
    options: {},
  };
  const table = [];
  for (const [option, meta] of Object.entries(options)) {
    const reportFile = path.join(here, "variants", option, "csp-report.json");
    const generated = fs.existsSync(reportFile) ? JSON.parse(fs.readFileSync(reportFile, "utf8")) : null;
    const engines = {};
    for (const engine of ENGINES) {
      const rows = readRows(engine, option);
      if (!rows) continue;
      engines[engine] = { summary: summarize(rows), rows };
      const s = engines[engine].summary;
      table.push({
        option,
        engine,
        status: `${s.statusOk}/${s.pages}`,
        violations: s.violations,
        directives: s.violatedDirectives.join(" ") || "-",
        prePaint: `${s.themePrePaint}/${s.pages}`,
        hydrated: `${s.hydrated}/${s.pages}`,
        nav: s.clientNavigation,
        redirect: s.localeRedirect,
      });
    }
    out.options[option] = {
      label: meta.label,
      expected: meta.expect,
      generated: generated && { ...generated, pages: generated.pages },
      engines,
    };
  }
  fs.writeFileSync(path.join(here, "results.json"), JSON.stringify(out, null, 2) + "\n");
  console.table(table);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) report();
