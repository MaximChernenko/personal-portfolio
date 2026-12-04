// Local pipeline run (Phase A, no accounts): the Build job's steps in order,
// on this machine: generate → build:export → finalize → the four Verify
// gates. Nothing is uploaded; there is no upload step here at all, and the
// forced-failure run stops at the scan gate, which is where the workflow's
// Build job stops before its upload step.
//
//   pnpm build:contracts && node scripts/local-run.mjs [--version <N>] [--omit <slug>]… [--force-fail scan]
//
// apps/site/out is the product's own fixture build (Playwright serves it):
// it is moved aside first and restored afterwards; the generated export is
// kept in .work/local/out for inspection.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { HARNESS, WORK_DIR, config, isFullSha, repoRoot, walk } from "../lib/common.mjs";

const { values } = parseArgs({
  options: {
    version: { type: "string", default: "1" },
    omit: { type: "string", multiple: true, default: [] },
    "force-fail": { type: "string", default: "none" },
  },
});
const root = repoRoot();
const work = path.join(WORK_DIR, "local");
const siteOut = path.join(root, "apps", "site", "out");
const backup = path.join(WORK_DIR, "site-out-backup");
const timings = path.join(work, "timings.jsonl");
const head = spawnSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).stdout?.trim();
const commit = isFullSha(head) ? head : config().workload.baseCommitFallback;
const omit = values.omit.flatMap((s) => ["--omit", s]);

function run(label, cmd, args, env = {}) {
  const start = Date.now();
  const res = spawnSync(cmd, args, { cwd: root, stdio: "inherit", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", ...env } });
  console.log(`step ${label}: exit ${res.status} in ${Date.now() - start} ms`);
  return res.status === 0;
}

fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(work, { recursive: true });
if (fs.existsSync(backup)) throw new Error(`${path.relative(root, backup)} exists: restore it to apps/site/out first`);
const hadOut = fs.existsSync(siteOut);
if (hadOut) fs.renameSync(siteOut, backup);

let failedAt = null;
try {
  const node = process.execPath;
  const g = path.join(HARNESS, "scripts", "generate.mjs");
  const gate = (name) => [path.join(HARNESS, "scripts", "gates", `${name}.mjs`), "--work", work, "--out", siteOut, "--timings", timings];
  const steps = [
    ["generate", node, [g, "export", "--version", values.version, "--commit", commit, "--work", work, ...omit, "--force-fail", values["force-fail"]]],
    ["build:export", "pnpm", ["--filter", "@portfolio/site", "build:export"], { SITE_EXPORT_FILE: path.join(work, "export.json") }],
    ["finalize", node, [g, "finalize", "--version", values.version, "--commit", commit, "--out", siteOut, ...omit]],
    ["gate:schema", node, gate("schema")],
    ["gate:a11y", node, gate("a11y")],
    ["gate:links", node, gate("links")],
    ["gate:scan", node, gate("scan")],
  ];
  for (const [label, cmd, args, env] of steps) {
    if (!run(label, cmd, args, env)) {
      failedAt = label;
      break;
    }
    if (label === "finalize") {
      const files = walk(siteOut);
      const projectPages = files.filter((f) => /^(en|uk)\/work\/[^/]+\/index\.html$/.test(f)).length;
      const expected = 2 * (config().workload.projects - values.omit.length);
      console.log(`  export: ${projectPages} Project pages (expected ${expected}), version.json ${files.includes("version.json") ? "present" : "MISSING"}`);
      if (projectPages !== expected || !files.includes("version.json")) {
        failedAt = "export-shape";
        break;
      }
    }
  }
  if (fs.existsSync(siteOut)) fs.cpSync(siteOut, path.join(work, "out"), { recursive: true });
} finally {
  fs.rmSync(siteOut, { recursive: true, force: true });
  if (hadOut) fs.renameSync(backup, siteOut);
}

if (failedAt) {
  console.log(`local-run: FAILED at ${failedAt}; the upload step is never reached`);
  process.exit(1);
}
console.log("local-run: all steps and the four gates passed (nothing uploaded)");
