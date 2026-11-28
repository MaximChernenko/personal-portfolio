// SP-F2 (6.8) run harness: LOCAL lab evidence only, disposable, Node built-ins.
//
// 1. Asserts the pinned versions (Node from .nvmrc, Next, Playwright and its
//    chromium-1254 build, Lighthouse 13.6.0), and that the product paths are
//    clean and identical to the baseline revision.
// 2. Starts the unchanged option-B static host (e2e/support/static-host.mjs)
//    on 3401 and the gzip-6 proxy (./proxy.mjs) on 3400.
// 3. Proxy fidelity: 200, 301 and 404 paths through the proxy vs the direct
//    host must match in status, CSP, cache-control, content-type, location
//    and decoded body. Any difference stops the run before Lighthouse starts.
// 4. Runs Lighthouse sequentially, 5 cold runs per URL (round-robin order),
//    each in a fresh Chrome process with a new temporary profile (Lighthouse's
//    chrome-launcher default) and storage reset left on.
// 5. Writes every raw report and log to the gitignored runs/. Nothing is
//    discarded or retried; report.mjs flags bad runs.
//
// Prerequisite: `pnpm build:contracts && pnpm --filter @portfolio/site build
// && pnpm check:bundle`. Usage: node run.mjs
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { compressible, startProxy } from "./proxy.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../../../../..");
const RUNS = path.join(here, "runs");
const HOST_DIR = path.join(here, "host", "site");
const SITE_OUT = path.join(repoRoot, "apps/site/out");

export const BASELINE_REVISION = "cbd53e5a6156b32685f46ab3486813d73cd4013a";
export const PROXY_PORT = 3400;
export const HOST_PORT = 3401;
export const RUNS_PER_URL = 5;
export const URLS = [
  "/",
  "/en/",
  "/uk/",
  "/en/work/fixture-complete-project/",
  "/uk/work/fixture-complete-project/",
];
export const PINNED = {
  node: fs.readFileSync(path.join(repoRoot, ".nvmrc"), "utf8").trim(),
  next: "16.4.5",
  playwright: "1.65.0",
  chromiumRevision: "1254",
  lighthouse: "13.6.0",
};
export const CHROME_PATH = path.join(
  os.homedir(),
  "Library/Caches/ms-playwright/chromium-1254/chrome-mac-arm64",
  "Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
);
// The plan's flags, plus --only-audits=errors-in-console: with
// --only-categories=performance alone Lighthouse skips that audit, which the
// plan's CSP-and-console check names. Lighthouse adds it to the performance
// audit set (union); it carries no performance weight.
export const LIGHTHOUSE_FLAGS = [
  "--only-categories=performance",
  "--only-audits=errors-in-console",
  "--form-factor=mobile",
  "--throttling-method=simulate",
  "--output=json",
  "--chrome-flags=--headless=new",
  "--quiet",
];
const PRODUCT_PATHS = [
  "apps",
  "packages",
  "e2e",
  "tooling",
  "playwright.config.ts",
  "package.json",
  "pnpm-lock.yaml",
];

const slug = (url) => (url === "/" ? "root" : url.replace(/^\/|\/$/g, "").replaceAll("/", "_"));
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const sh = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { cwd: repoRoot, encoding: "utf8", ...opts }).trim();

function fail(message) {
  console.error(`run.mjs: ${message}`);
  process.exit(1);
}

function lighthouseVersion() {
  return spawnSync("pnpm", ["dlx", `lighthouse@${PINNED.lighthouse}`, "--version"], {
    cwd: repoRoot,
    encoding: "utf8",
  })
    .stdout.trim()
    .split("\n")[0];
}

/** "AC Power, battery 99% finishing charge", without device identifiers. */
export function powerState(pmset) {
  const source = pmset.match(/drawing from '([^']+)'/)?.[1] ?? "unknown source";
  const battery = pmset.match(/(\d+%;\s*[^;]+)/)?.[1];
  return battery ? `${source}, battery ${battery.replace(";", "")}` : source;
}

function environment() {
  const site = createRequire(path.join(repoRoot, "apps/site/package.json"));
  const root = createRequire(path.join(repoRoot, "package.json"));
  const nextPkg = site("next/package.json");
  const reactPkg = site("react/package.json");
  const playwrightPkgFile = root.resolve("@playwright/test/package.json");
  const playwrightPkg = readJson(playwrightPkgFile);
  const core = createRequire(playwrightPkgFile).resolve("playwright-core/package.json");
  const browsers = readJson(path.join(path.dirname(core), "browsers.json"));
  const chromium = browsers.browsers.find((b) => b.name === "chromium");
  const lighthouse = lighthouseVersion();
  const chromeVersion = fs.existsSync(CHROME_PATH)
    ? sh(CHROME_PATH, ["--version"])
    : null;
  let power = null;
  try {
    power = powerState(sh("pmset", ["-g", "batt"]));
  } catch {
    power = "unknown";
  }
  let osVersion = `${os.type()} ${os.release()}`;
  try {
    osVersion = `macOS ${sh("sw_vers", ["-productVersion"])} (${sh("sw_vers", ["-buildVersion"])})`;
  } catch {
    // not macOS
  }
  return {
    node: process.version,
    pnpm: sh("pnpm", ["--version"]),
    next: nextPkg.version,
    react: reactPkg.version,
    playwright: playwrightPkg.version,
    chromiumRevision: chromium?.revision,
    chromiumBrowserVersion: chromium?.browserVersion,
    chromePath: CHROME_PATH.replace(os.homedir(), "~"),
    chromeVersion,
    lighthouse,
    machine: {
      cpu: os.cpus()[0]?.model,
      cores: os.cpus().length,
      memoryGiB: Math.round(os.totalmem() / 1024 ** 3),
      arch: os.arch(),
      os: osVersion,
      power,
    },
    git: {
      head: sh("git", ["rev-parse", "HEAD"]),
      branch: sh("git", ["rev-parse", "--abbrev-ref", "HEAD"]),
      productPathsStatus: sh("git", ["status", "--short", ...PRODUCT_PATHS]),
      productPathsDiffFromBaseline: sh("git", ["diff", "--name-only", BASELINE_REVISION, "--", ...PRODUCT_PATHS]),
    },
  };
}

function assertPinned(env) {
  const problems = [];
  if (env.node !== `v${PINNED.node}`) problems.push(`Node ${env.node}, pinned v${PINNED.node} (.nvmrc)`);
  if (env.next !== PINNED.next) problems.push(`Next ${env.next}, pinned ${PINNED.next}`);
  if (env.playwright !== PINNED.playwright) problems.push(`@playwright/test ${env.playwright}, pinned ${PINNED.playwright}`);
  if (env.chromiumRevision !== PINNED.chromiumRevision) problems.push(`chromium revision ${env.chromiumRevision}, pinned ${PINNED.chromiumRevision}`);
  if (!env.chromeVersion) problems.push(`no Chromium at ${CHROME_PATH}`);
  if (env.lighthouse !== PINNED.lighthouse) problems.push(`Lighthouse ${env.lighthouse}, pinned ${PINNED.lighthouse}`);
  // Later commits may touch documentation only: the product paths must equal the baseline.
  if (env.git.productPathsDiffFromBaseline) problems.push(`product paths differ from baseline ${BASELINE_REVISION}:\n${env.git.productPathsDiffFromBaseline}`);
  if (env.git.productPathsStatus) problems.push(`product paths not clean:\n${env.git.productPathsStatus}`);
  if (!fs.existsSync(path.join(SITE_OUT, "index.html"))) problems.push("no apps/site/out export: build it first");
  if (problems.length) fail(`pinned environment not met:\n- ${problems.join("\n- ")}`);
}

function portFree(port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once("error", () => resolve(false));
    probe.once("listening", () => probe.close(() => resolve(true)));
    probe.listen(port, "127.0.0.1");
  });
}

function startHost() {
  const child = spawn(
    process.execPath,
    [
      "e2e/support/static-host.mjs",
      "--src",
      SITE_OUT,
      "--dir",
      HOST_DIR,
      "--port",
      String(HOST_PORT),
    ],
    { cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"] },
  );
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("static host did not start")), 30_000);
    child.stdout.on("data", (data) => {
      if (String(data).includes("static host:")) {
        clearTimeout(timer);
        resolve(child);
      }
    });
    child.stderr.on("data", (data) => process.stderr.write(data));
    child.on("exit", (code) => reject(new Error(`static host exited with ${code}`)));
  });
}

function get(port, urlPath, headers = {}) {
  return new Promise((resolve, reject) => {
    http
      .get({ host: "127.0.0.1", port, path: urlPath, headers }, (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () =>
          resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }),
        );
      })
      .on("error", reject);
  });
}

const FIDELITY_HEADERS = [
  "content-security-policy",
  "cache-control",
  "content-type",
  "location",
];

async function fidelityCheck() {
  const html = fs.readFileSync(path.join(SITE_OUT, "en/index.html"), "utf8");
  const assets = [
    ...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g),
  ].map((m) => m[1]);
  const cases = [
    ...URLS.map((p) => ({ path: p, expect: 200 })),
    ...[...new Set(assets)].map((p) => ({ path: p, expect: 200 })),
    { path: "/en", expect: 301 },
    { path: "/uk/work/fixture-complete-project", expect: 301 },
    { path: "/x", expect: 404 },
    { path: "/en/missing/", expect: 404 },
    { path: "/uk/missing/", expect: 404 },
    { path: "/favicon.ico", expect: 404 },
  ];
  const rows = [];
  for (const c of cases) {
    const direct = await get(HOST_PORT, c.path);
    const proxied = await get(PROXY_PORT, c.path, {
      "accept-encoding": "gzip, deflate, br, zstd",
    });
    const encoding = proxied.headers["content-encoding"] ?? null;
    const decoded = encoding === "gzip" ? zlib.gunzipSync(proxied.body) : proxied.body;
    const shouldEncode = direct.body.length > 0 && compressible(direct.headers["content-type"]);
    const diffs = [];
    if (direct.status !== c.expect) diffs.push(`direct status ${direct.status}, expected ${c.expect}`);
    if (proxied.status !== direct.status) diffs.push(`status ${proxied.status} vs ${direct.status}`);
    for (const h of FIDELITY_HEADERS) {
      if (proxied.headers[h] !== direct.headers[h]) {
        diffs.push(`${h}: ${proxied.headers[h]} vs ${direct.headers[h]}`);
      }
    }
    if (!decoded.equals(direct.body)) diffs.push("decoded body differs");
    if (shouldEncode !== (encoding === "gzip")) diffs.push(`content-encoding ${encoding}, expected ${shouldEncode ? "gzip" : "none"}`);
    if (encoding === "gzip" && !/accept-encoding/i.test(proxied.headers.vary ?? "")) diffs.push("no Vary: Accept-Encoding");
    if (encoding === "gzip" && proxied.headers["content-length"]) diffs.push("content-length kept on an encoded body");
    rows.push({
      path: c.path,
      status: direct.status,
      contentType: direct.headers["content-type"] ?? null,
      location: direct.headers.location ?? null,
      bodyBytes: direct.body.length,
      wireBytes: proxied.body.length,
      encoding,
      pass: diffs.length === 0,
      diffs,
    });
  }
  return { pass: rows.every((r) => r.pass), rows };
}

// Async on purpose: the proxy runs in this process, so a synchronous spawn
// would block its event loop and stall every request.
function lighthouseAsync(args) {
  return new Promise((resolve) => {
    const child = spawn("pnpm", ["dlx", `lighthouse@${PINNED.lighthouse}`, ...args], {
      cwd: repoRoot,
      env: { ...process.env, CHROME_PATH },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    const timer = setTimeout(() => child.kill("SIGKILL"), 180_000);
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ status: null, signal: null, error, stdout, stderr });
    });
    child.on("close", (status, signal) => {
      clearTimeout(timer);
      resolve({ status, signal, error: null, stdout, stderr });
    });
  });
}

async function runLighthouse(url, run) {
  const id = `${slug(url)}-r${run}`;
  const outputPath = path.join(RUNS, `${id}.json`);
  const startedAt = new Date().toISOString();
  const result = await lighthouseAsync([
    `http://127.0.0.1:${PROXY_PORT}${url}`,
    ...LIGHTHOUSE_FLAGS,
    `--output-path=${outputPath}`,
  ]);
  fs.writeFileSync(
    path.join(RUNS, `${id}.log`),
    `${result.stdout}\n--- stderr ---\n${result.stderr}`,
  );
  return {
    id,
    url,
    run,
    startedAt,
    finishedAt: new Date().toISOString(),
    exitCode: result.status,
    signal: result.signal,
    error: result.error?.message ?? null,
    report: fs.existsSync(outputPath) ? path.basename(outputPath) : null,
  };
}

async function main() {
  const env = environment();
  assertPinned(env);
  for (const port of [PROXY_PORT, HOST_PORT]) {
    if (!(await portFree(port))) fail(`port ${port} is in use`);
  }
  fs.rmSync(RUNS, { recursive: true, force: true });
  fs.mkdirSync(RUNS, { recursive: true });

  const host = await startHost();
  const proxy = await startProxy({ port: PROXY_PORT, upstream: HOST_PORT });
  const stop = () => {
    proxy.close();
    host.kill();
  };
  try {
    const fidelity = await fidelityCheck();
    fs.writeFileSync(path.join(RUNS, "fidelity.json"), JSON.stringify(fidelity, null, 2));
    if (!fidelity.pass) {
      for (const row of fidelity.rows.filter((r) => !r.pass)) {
        console.error(`fidelity ${row.path}: ${row.diffs.join("; ")}`);
      }
      fail("proxy fidelity check failed: Lighthouse not started");
    }
    console.log(`proxy fidelity: ${fidelity.rows.length} paths identical`);

    const manifest = {
      evidenceClass: "LOCAL lab",
      startedAt: new Date().toISOString(),
      environment: env,
      lighthouseCommand: `CHROME_PATH=<chromium-1254> pnpm dlx lighthouse@${PINNED.lighthouse} <url> ${LIGHTHOUSE_FLAGS.join(" ")} --output-path=<runs/id.json>`,
      order: "round-robin: run 1 of every URL, then run 2, ...",
      proxy: { port: PROXY_PORT, upstream: HOST_PORT, gzipLevel: 6 },
      runs: [],
    };
    for (let run = 1; run <= RUNS_PER_URL; run += 1) {
      for (const url of URLS) {
        const record = await runLighthouse(url, run);
        manifest.runs.push(record);
        console.log(`${record.id}: exit ${record.exitCode}${record.report ? "" : " (no report)"}`);
        fs.writeFileSync(path.join(RUNS, "manifest.json"), JSON.stringify(manifest, null, 2));
      }
    }
    manifest.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(RUNS, "manifest.json"), JSON.stringify(manifest, null, 2));
  } finally {
    stop();
  }
}

await main();
