// Playwright globalSetup for the SP-F3 run. Setup clears the previous run's
// per-engine rows and refuses to start without prepared variants; the
// returned teardown merges the rows into the committed results.json (LOCAL
// evidence, content-free: paths, timings, booleans, browser messages).
//
// Cross-row rule (plan, Design Notes): the stored-uk redirect's "no paint"
// check counts only where the paint-probe control of the same engine and
// variant detected an FCP; otherwise it becomes inconclusive.
//
// Re-run the merge alone: node report.mjs --merge
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../../../../..");
const ENGINES = ["chromium", "firefox", "webkit"];
const VARIANTS = { none: "control: no CSP", B: "option B: early meta CSP (V1 policy and hashes)" };

function readRows(engine, variant) {
  const file = path.join(here, "results", engine, `${variant}.jsonl`);
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function outcomeOf(checks) {
  const failed = Object.keys(checks).filter((k) => checks[k] === false);
  const inconclusive = Object.keys(checks).filter((k) => checks[k] === null);
  return { outcome: failed.length ? "fail" : inconclusive.length ? "inconclusive" : "pass", failed, inconclusive };
}

function applyControlRule(rows) {
  const control = rows.find((r) => r.row === "paint-probe-control");
  const redirect = rows.find((r) => r.row === "stored-uk-locale-less");
  if (!redirect) return;
  const proven = control?.checks.fcpInPagehideRecord === true;
  redirect.probeControlProven = proven;
  if (!proven && redirect.checks.noPaintBeforePagehide !== null) {
    redirect.checks.noPaintBeforePagehide = null;
    Object.assign(redirect, outcomeOf(redirect.checks));
  }
}

const version = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")).version;
  } catch {
    return null;
  }
};

export function merge() {
  const out = {
    evidenceClass: "LOCAL",
    note:
      "Patched apps/site export (head-scripts.patch) served by V1's csp/serve.mjs on 127.0.0.1. Says nothing about host-delivered CSP.",
    run: new Date().toISOString().slice(0, 10),
    versions: {
      node: process.version,
      next: version(path.join(repoRoot, "apps", "site", "node_modules", "next", "package.json")),
      playwright: version(path.join(repoRoot, "node_modules", "@playwright", "test", "package.json")),
      browsers: {},
    },
    variants: {},
  };
  const table = [];
  for (const [variant, label] of Object.entries(VARIANTS)) {
    const reportFile = path.join(here, "variants", `${variant}-report.json`);
    const prepared = fs.existsSync(reportFile) ? JSON.parse(fs.readFileSync(reportFile, "utf8")) : null;
    const engines = {};
    for (const engine of ENGINES) {
      const rows = readRows(engine, variant);
      if (!rows.length) continue;
      applyControlRule(rows);
      rows.sort((a, b) => a.row.localeCompare(b.row));
      out.versions.browsers[engine] = rows[0].browserVersion;
      const loads = rows.flatMap((r) => r.loads ?? []);
      const summary = {
        rows: rows.length,
        pass: rows.filter((r) => r.outcome === "pass").length,
        fail: rows.filter((r) => r.outcome === "fail").length,
        inconclusive: rows.filter((r) => r.outcome === "inconclusive").length,
        fcpReported: `${loads.filter((l) => typeof l.fcp === "number" && l.fcp > 0).length}/${loads.length} loads`,
        deviations: rows
          .filter((r) => r.outcome !== "pass")
          .map((r) => ({ row: r.row, outcome: r.outcome, failed: r.failed, inconclusive: r.inconclusive })),
      };
      engines[engine] = { summary, rows };
      table.push({ variant, engine, rows: summary.rows, pass: summary.pass, fail: summary.fail, inconclusive: summary.inconclusive, fcp: summary.fcpReported });
    }
    out.variants[variant] = { label, prepared, engines };
  }
  fs.writeFileSync(path.join(here, "results.json"), JSON.stringify(out, null, 2) + "\n");
  console.table(table);
}

export default function setup() {
  for (const variant of Object.keys(VARIANTS)) {
    if (!fs.existsSync(path.join(here, "variants", variant, "index.html"))) {
      throw new Error(`variants/${variant} missing: run node prepare.mjs first`);
    }
  }
  for (const engine of ENGINES) fs.rmSync(path.join(here, "results", engine), { recursive: true, force: true });
  return merge;
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes("--merge")) merge();
