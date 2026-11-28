// SP-F2 (6.8) report: trims the raw Lighthouse reports in runs/ into the one
// committed data file, results.json. LOCAL lab evidence only; Node built-ins
// plus the repository's own tooling/check-public-bundle.mjs exports.
//
// Size classes, never mixed (Owner Decision 7):
// - measured: raw bytes on disk (the export, or the served option-B copy for
//   HTML, which carries the meta CSP);
// - transferred: Lighthouse `transferSize` on the local gzip-6 wire (body plus
//   response headers);
// - estimated: offline node:zlib compression of a file (gzip-6, gzip-9,
//   brotli-11).
// Attribution figures are approximate: compression is not additive across
// modules in a chunk.
//
// Prerequisites: node run.mjs, and `pnpm check:bundle` (the analyzer data in
// apps/site/.next/diagnostics/analyze). Usage: node report.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import zlib from "node:zlib";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../../../../..");
const RUNS = path.join(here, "runs");
const SITE = path.join(repoRoot, "apps/site");
const SITE_OUT = path.join(SITE, "out");
const SERVED = path.join(here, "host", "site");
const { parseGraph, moduleOrigin, checkGraph } = await import(
  pathToFileURL(path.join(repoRoot, "tooling/check-public-bundle.mjs")).href
);

const KIB = 1024;
const CANDIDATE_ALLOWANCE = 25 * KIB;
const NFR_PERF_1 = { lcpMs: 2500, cls: 0.1, tbtMs: 200 };
const FRAMEWORK = new Set(["next", "react", "react-dom", "scheduler", "@swc/helpers"]);
const APPLICATION = new Set(["apps/site/", "packages/public-ui/", "clsx"]);
const LOCALE_CHOICE_MODULE = "apps/site/app/locale-choice.tsx";
const LOCALE_CHOICE_MARKER = "a[data-language-switch]";
const ROUTE_OF = {
  "/": "/",
  "/en/": "/[locale]",
  "/uk/": "/[locale]",
  "/en/work/fixture-complete-project/": "/[locale]/work/[slug]",
  "/uk/work/fixture-complete-project/": "/[locale]/work/[slug]",
};

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const round = (n, d = 1) => (n === null || n === undefined ? null : Math.round(n * 10 ** d) / 10 ** d);

function median(values) {
  const v = values.filter((x) => typeof x === "number").sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}
function spread(values, d = 1) {
  const v = values.filter((x) => typeof x === "number");
  return {
    median: round(median(v), d),
    min: v.length ? round(Math.min(...v), d) : null,
    max: v.length ? round(Math.max(...v), d) : null,
    n: v.length,
  };
}
function estimates(buffer) {
  return {
    gzip6: zlib.gzipSync(buffer, { level: 6 }).length,
    gzip9: zlib.gzipSync(buffer, { level: 9 }).length,
    brotli11: zlib.brotliCompressSync(buffer, {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
        [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buffer.length,
      },
    }).length,
  };
}
const sum = (rows, key) => rows.reduce((t, r) => t + (r[key] ?? 0), 0);

// ---------------------------------------------------------------- runs
const manifest = readJson(path.join(RUNS, "manifest.json"));
// Keep the power state without device identifiers (pmset names the battery).
const power = manifest.environment?.machine?.power;
if (typeof power === "string" && /id=\d+/.test(power)) {
  const source = power.match(/drawing from '([^']+)'/)?.[1] ?? "unknown source";
  const battery = power.match(/(\d+%;\s*[^;]+)/)?.[1]?.replace(";", "");
  manifest.environment.machine.power = battery ? `${source}, battery ${battery}` : source;
}
const fidelity = readJson(path.join(RUNS, "fidelity.json"));

function urlPath(url) {
  try {
    const u = new URL(url);
    return u.pathname + u.search;
  } catch {
    return url;
  }
}

function trimRun(record) {
  const base = { id: record.id, url: record.url, run: record.run, startedAt: record.startedAt, exitCode: record.exitCode };
  if (!record.report) return { ...base, clean: false, flags: ["no report"] };
  const r = readJson(path.join(RUNS, record.report));
  const a = r.audits;
  const num = (id) => a[id]?.numericValue ?? null;
  const requests = a["network-requests"]?.details?.items ?? [];
  const consoleItems = a["errors-in-console"]?.details?.items ?? [];
  const lcpNode = (a["lcp-breakdown-insight"]?.details?.items ?? []).find((i) => i.type === "node");
  const lcpSubparts = (a["lcp-breakdown-insight"]?.details?.items ?? []).find((i) => i.type === "table")?.items ?? [];
  const tree = (a["network-dependency-tree-insight"]?.details?.items ?? []).find(
    (i) => i.value?.type === "network-tree",
  )?.value;
  const longestChain = [];
  for (let level = tree?.chains; level && Object.keys(level).length; ) {
    const next = Object.values(level).find((n) => n.isLongest) ?? Object.values(level)[0];
    longestChain.push({ path: urlPath(next.url), endMs: next.navStartToEndTime, transferSize: next.transferSize });
    level = next.children;
  }
  const flags = [];
  if (record.exitCode !== 0) flags.push(`exit ${record.exitCode}`);
  if (r.runtimeError) flags.push(`runtimeError ${r.runtimeError.code}`);
  if (r.runWarnings?.length) flags.push(...r.runWarnings.map((w) => `runWarning: ${w}`));
  const redirected = urlPath(r.finalDisplayedUrl) !== record.url || urlPath(r.mainDocumentUrl ?? r.finalDisplayedUrl) !== record.url;
  if (redirected) flags.push(`redirected to ${r.finalDisplayedUrl}`);
  const cachedRequests = requests.filter((q) => !(q.transferSize > 0) && q.statusCode !== 301);
  if (cachedRequests.length) flags.push(`${cachedRequests.length} request(s) with no wire transfer (not cold)`);
  const mtwb = Object.fromEntries(
    (a["mainthread-work-breakdown"]?.details?.items ?? []).map((i) => [i.group, round(i.duration)]),
  );
  return {
    ...base,
    clean: flags.length === 0,
    flags,
    lighthouseVersion: r.lighthouseVersion,
    fetchTime: r.fetchTime,
    finalDisplayedUrl: urlPath(r.finalDisplayedUrl),
    mainDocumentUrl: urlPath(r.mainDocumentUrl ?? ""),
    benchmarkIndex: r.environment?.benchmarkIndex ?? null,
    performanceScore: r.categories?.performance?.score ?? null,
    metrics: {
      fcpMs: round(num("first-contentful-paint")),
      lcpMs: round(num("largest-contentful-paint")),
      tbtMs: round(num("total-blocking-time")),
      cls: round(num("cumulative-layout-shift"), 4),
      speedIndexMs: round(num("speed-index")),
      ttiMs: round(num("interactive")),
      maxPotentialFidMs: round(num("max-potential-fid")),
    },
    mainThread: { totalMs: round(num("mainthread-work-breakdown")), byGroupMs: mtwb },
    bootup: (a["bootup-time"]?.details?.items ?? []).map((i) => ({
      script: urlPath(i.url),
      totalMs: round(i.total),
      scriptingMs: round(i.scripting),
      parseCompileMs: round(i.scriptParseCompile),
    })),
    console: {
      errorsInConsoleScore: a["errors-in-console"]?.score ?? null,
      errors: consoleItems.map((i) => ({ source: i.source, description: i.description, url: urlPath(i.sourceLocation?.url ?? i.url ?? "") })),
      cspViolations: consoleItems.filter((i) => /content security policy|content-security-policy/i.test(i.description ?? "")).length,
    },
    lcp: {
      element: lcpNode ? { nodeLabel: lcpNode.nodeLabel, selector: lcpNode.selector, snippet: lcpNode.snippet } : null,
      subpartsMs: Object.fromEntries(lcpSubparts.map((s) => [s.subpart, round(s.duration)])),
    },
    layoutShifts: (a["layout-shifts"]?.details?.items ?? []).map((i) => ({
      score: i.score,
      node: i.node?.selector ?? null,
      causes: (i.subItems?.items ?? []).map((s) => (s.extra?.value ? `${s.cause}: ${urlPath(s.extra.value)}` : s.cause)),
    })),
    clsCulprits: ((a["cls-culprits-insight"]?.details?.items ?? []).find((i) => i.type === "table")?.items ?? []).filter((i) => i.node?.value !== "Total").length,
    fontDisplayInsight: {
      score: a["font-display-insight"]?.score ?? null,
      items: (a["font-display-insight"]?.details?.items ?? []).map((i) => ({ path: urlPath(i.url), wastedMs: i.wastedMs })),
    },
    renderBlocking: (a["render-blocking-insight"]?.details?.items ?? []).map((i) => ({ path: urlPath(i.url), transferSize: i.totalBytes, durationMs: i.wastedMs })),
    longestChain,
    totalByteWeight: num("total-byte-weight"),
    requests: requests.map((q) => ({
      path: urlPath(q.url),
      resourceType: q.resourceType ?? null,
      mimeType: q.mimeType ?? null,
      statusCode: q.statusCode,
      transferSize: q.transferSize,
      resourceSize: q.resourceSize,
      priority: q.priority,
      startMs: round(q.rendererStartTime ?? q.networkRequestTime),
      endMs: round(q.networkEndTime),
    })),
    configSettings: r.configSettings,
  };
}

const runs = manifest.runs.map(trimRun);

// Every report must share one configuration.
const configs = new Set(runs.filter((r) => r.configSettings).map((r) => JSON.stringify(r.configSettings)));
const configSettings = runs.find((r) => r.configSettings)?.configSettings ?? null;
for (const run of runs) delete run.configSettings;

// ---------------------------------------------------------------- per URL
const URLS = [...new Set(manifest.runs.map((r) => r.url))];
const METRICS = ["fcpMs", "lcpMs", "tbtMs", "cls", "speedIndexMs", "ttiMs", "maxPotentialFidMs"];

function htmlFor(url, dir) {
  return path.join(dir, url.replace(/^\//, ""), "index.html");
}

function scriptTags(html) {
  const tags = [];
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    const src = m[1].match(/\bsrc="([^"]+)"/)?.[1] ?? null;
    tags.push({ attributes: m[1].trim(), src, noModule: /\bnoModule\b/i.test(m[1]), text: m[2] });
  }
  return tags;
}

function classifyInline(text, attributes) {
  if (/^\(function\(\)\{try\{var s=null;try\{s=window\.localStorage\.getItem\('locale'\)/.test(text)) return "locale head script";
  if (/id="_R_"/.test(attributes)) return "Turbopack chunk-list bootstrap (_R_)";
  if (/self\.__next_f/.test(text)) return "RSC flight data (self.__next_f)";
  return "other";
}

const routeStats = readJson(path.join(SITE, ".next/diagnostics/route-bundle-stats.json"));

const perUrl = URLS.map((url) => {
  const urlRuns = runs.filter((r) => r.url === url);
  const clean = urlRuns.filter((r) => r.clean);
  const metrics = Object.fromEntries(METRICS.map((m) => [m, spread(urlRuns.map((r) => r.metrics?.[m]), m === "cls" ? 4 : 1)]));
  const groups = [...new Set(urlRuns.flatMap((r) => Object.keys(r.mainThread?.byGroupMs ?? {})))];
  const mainThreadByGroup = Object.fromEntries(groups.map((g) => [g, spread(urlRuns.map((r) => r.mainThread?.byGroupMs?.[g] ?? 0))]));
  const bootScripts = [...new Set(urlRuns.flatMap((r) => (r.bootup ?? []).map((b) => b.script)))];
  const bootup = bootScripts.map((script) => {
    const rows = urlRuns.map((r) => (r.bootup ?? []).find((b) => b.script === script));
    return {
      script,
      seenInRuns: rows.filter(Boolean).length,
      totalMs: spread(rows.map((b) => b?.totalMs)),
      scriptingMs: spread(rows.map((b) => b?.scriptingMs)),
      parseCompileMs: spread(rows.map((b) => b?.parseCompileMs)),
    };
  });

  // JS inventory: every Script request of the cold load, with sizes in three classes.
  const scriptPaths = [...new Set(urlRuns.flatMap((r) => (r.requests ?? []).filter((q) => q.resourceType === "Script").map((q) => q.path)))];
  const scripts = scriptPaths.map((p) => {
    const file = path.join(SITE_OUT, p);
    const buffer = fs.existsSync(file) ? fs.readFileSync(file) : null;
    const transfers = urlRuns.map((r) => (r.requests ?? []).find((q) => q.path === p)?.transferSize);
    return {
      path: p,
      seenInRuns: transfers.filter((t) => typeof t === "number").length,
      measured: buffer?.length ?? null,
      transferred: spread(transfers, 0),
      estimated: buffer ? estimates(buffer) : null,
    };
  });
  const served = fs.readFileSync(htmlFor(url, SERVED));
  const exported = fs.readFileSync(htmlFor(url, SITE_OUT), "utf8");
  const tags = scriptTags(served.toString("utf8"));
  const inline = tags
    .filter((t) => !t.src)
    .map((t) => ({ kind: classifyInline(t.text, t.attributes), measured: Buffer.byteLength(t.text) }));
  const inlineByKind = {};
  for (const i of inline) {
    inlineByKind[i.kind] ??= { count: 0, measured: 0 };
    inlineByKind[i.kind].count += 1;
    inlineByKind[i.kind].measured += i.measured;
  }
  const inlineText = Buffer.from(tags.filter((t) => !t.src).map((t) => t.text).join(""));
  const docTransfers = urlRuns.map((r) => (r.requests ?? []).find((q) => q.resourceType === "Document")?.transferSize);
  const htmlSrc = tags.filter((t) => t.src).map((t) => ({ src: t.src, noModule: t.noModule }));
  const route = ROUTE_OF[url];
  const statsChunks = (routeStats.find((s) => s.route === route)?.firstLoadChunkPaths ?? []).map((c) => c.replace(/^\.next/, "/_next"));
  const requested = new Set(scriptPaths);
  const crossCheck = {
    htmlScriptSrc: htmlSrc,
    routeBundleStatsChunks: statsChunks,
    routeBundleStatsUncompressedBytes: routeStats.find((s) => s.route === route)?.firstLoadUncompressedJsBytes ?? null,
    inHtmlNotRequested: htmlSrc.filter((s) => !requested.has(s.src)),
    requestedNotInHtml: scriptPaths.filter((p) => !htmlSrc.some((s) => s.src === p)),
    inStatsNotRequested: statsChunks.filter((c) => !requested.has(c)),
    requestedNotInStats: scriptPaths.filter((p) => !statsChunks.includes(p)),
  };
  const otherFetches = [...new Set(urlRuns.flatMap((r) => (r.requests ?? []).filter((q) => q.resourceType !== "Script" && q.resourceType !== "Document").map((q) => `${q.resourceType} ${q.path} ${q.statusCode}`)))];
  const rscFetches = otherFetches.filter((f) => /\.txt\b/.test(f));
  const fonts = [...new Set(urlRuns.flatMap((r) => (r.requests ?? []).filter((q) => q.resourceType === "Font").map((q) => q.path)))].map((p) => {
    const rows = urlRuns.map((r) => (r.requests ?? []).find((q) => q.path === p));
    return {
      path: p,
      measured: fs.existsSync(path.join(SITE_OUT, p)) ? fs.statSync(path.join(SITE_OUT, p)).size : null,
      transferred: spread(rows.map((q) => q?.transferSize), 0),
      priority: [...new Set(rows.map((q) => q?.priority).filter(Boolean))],
      startMs: spread(rows.map((q) => q?.startMs)),
      endMs: spread(rows.map((q) => q?.endMs)),
      preloaded: exported.includes(`<link rel="preload" href="${p}" as="font"`),
    };
  });
  const lcpElements = {};
  for (const r of urlRuns) {
    const key = r.lcp?.element ? `${r.lcp.element.nodeLabel} | ${r.lcp.element.selector}` : "none";
    lcpElements[key] = (lcpElements[key] ?? 0) + 1;
  }
  const subparts = [...new Set(urlRuns.flatMap((r) => Object.keys(r.lcp?.subpartsMs ?? {})))];
  return {
    url,
    route,
    runs: urlRuns.length,
    cleanRuns: clean.length,
    conclusive: clean.length >= 5,
    flaggedRuns: urlRuns.filter((r) => !r.clean).map((r) => ({ id: r.id, flags: r.flags })),
    finalUrls: [...new Set(urlRuns.map((r) => r.finalDisplayedUrl))],
    performanceScore: spread(urlRuns.map((r) => r.performanceScore), 2),
    benchmarkIndex: spread(urlRuns.map((r) => r.benchmarkIndex), 0),
    metrics,
    nfrPerf1: {
      lcp: metrics.lcpMs.median !== null && metrics.lcpMs.median <= NFR_PERF_1.lcpMs,
      cls: metrics.cls.median !== null && metrics.cls.median <= NFR_PERF_1.cls,
      tbt: metrics.tbtMs.median !== null && metrics.tbtMs.median <= NFR_PERF_1.tbtMs,
    },
    mainThread: { totalMs: spread(urlRuns.map((r) => r.mainThread?.totalMs)), byGroupMs: mainThreadByGroup },
    bootup,
    console: {
      errorsPerRun: urlRuns.map((r) => r.console?.errors?.length ?? null),
      cspViolationsPerRun: urlRuns.map((r) => r.console?.cspViolations ?? null),
      distinctErrors: [...new Set(urlRuns.flatMap((r) => (r.console?.errors ?? []).map((e) => `${e.source}: ${e.description} (${e.url})`)))],
    },
    js: {
      external: scripts,
      externalTotals: {
        count: scripts.length,
        measured: sum(scripts, "measured"),
        transferred: scripts.reduce((t, s) => t + (s.transferred.median ?? 0), 0),
        estimatedGzip6: scripts.reduce((t, s) => t + (s.estimated?.gzip6 ?? 0), 0),
        estimatedGzip9: scripts.reduce((t, s) => t + (s.estimated?.gzip9 ?? 0), 0),
        estimatedBrotli11: scripts.reduce((t, s) => t + (s.estimated?.brotli11 ?? 0), 0),
      },
      inline: {
        count: inline.length,
        measured: sum(inline, "measured"),
        byKind: inlineByKind,
        estimatedAllInlineConcatenated: estimates(inlineText),
        note: "Inline scripts travel inside the HTML document; their wire bytes are part of the document's transfer and are not separable.",
      },
      document: {
        measuredServed: served.length,
        measuredExport: Buffer.byteLength(exported),
        transferred: spread(docTransfers, 0),
        estimated: estimates(served),
      },
      crossCheck,
      nonJsFetches: otherFetches,
      rscTxtFetches: rscFetches,
    },
    fonts,
    lcp: {
      elements: lcpElements,
      subpartsMs: Object.fromEntries(subparts.map((s) => [s, spread(urlRuns.map((r) => r.lcp?.subpartsMs?.[s]))])),
    },
    layoutShiftsPerRun: urlRuns.map((r) => r.layoutShifts?.length ?? null),
    layoutShiftCauses: [...new Set(urlRuns.flatMap((r) => (r.layoutShifts ?? []).flatMap((s) => s.causes)))],
    clsCulpritsPerRun: urlRuns.map((r) => r.clsCulprits ?? null),
    fontDisplayInsight: { scores: [...new Set(urlRuns.map((r) => r.fontDisplayInsight?.score))], items: [...new Set(urlRuns.flatMap((r) => (r.fontDisplayInsight?.items ?? []).map((i) => i.path)))] },
    renderBlocking: [...new Set(urlRuns.flatMap((r) => (r.renderBlocking ?? []).map((b) => b.path)))],
    longestChainRun1: urlRuns[0]?.longestChain ?? [],
    longestChainsSeen: [...new Set(urlRuns.map((r) => (r.longestChain ?? []).map((c) => c.path).join(" -> ")))],
    totalByteWeight: spread(urlRuns.map((r) => r.totalByteWeight), 0),
  };
});

// ---------------------------------------------------------------- offline table
const chunkDir = path.join(SITE_OUT, "_next/static/chunks");
const offline = fs
  .readdirSync(chunkDir)
  .filter((f) => f.endsWith(".js") || f.endsWith(".css"))
  .sort()
  .map((f) => {
    const buffer = fs.readFileSync(path.join(chunkDir, f));
    return { file: `/_next/static/chunks/${f}`, measured: buffer.length, ...estimates(buffer) };
  });

// ---------------------------------------------------------------- attribution
function analyzerGraph() {
  const nextBin = createRequire(path.join(SITE, "package.json")).resolve("next/dist/bin/next");
  const result = spawnSync(process.execPath, [nextBin, "analyze", "export"], {
    cwd: SITE,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", SITE_EXPORT_FILE: "fixtures/site-export.json" },
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  if (result.status !== 0) throw new Error(`next analyze export failed: run \`pnpm check:bundle\` first\n${result.stderr}`);
  return parseGraph(result.stdout);
}

const graph = analyzerGraph();
const bundleCheck = checkGraph(graph);
const originClass = (label) => (FRAMEWORK.has(label) ? "framework" : APPLICATION.has(label) ? "application" : "other");

function analyzerChunks(route) {
  const chunks = new Map();
  for (const rec of graph) {
    if (rec.type !== "part" || rec.route !== route) continue;
    if (!String(rec.filename).startsWith("[client-fs]") || !rec.filename.endsWith(".js")) continue;
    const name = rec.filename.replace("[client-fs]", "");
    const chunk = chunks.get(name) ?? { name, raw: 0, byOrigin: {}, byClass: {}, modules: [] };
    const origin = moduleOrigin(rec.source_path).label;
    chunk.raw += rec.size;
    chunk.byOrigin[origin] = (chunk.byOrigin[origin] ?? 0) + rec.size;
    chunk.byClass[originClass(origin)] = (chunk.byClass[originClass(origin)] ?? 0) + rec.size;
    if (originClass(origin) === "application") {
      chunk.modules.push({ module: rec.source_path.replace(/^\[project\]\//, ""), raw: rec.size });
    }
    chunks.set(name, chunk);
  }
  return [...chunks.values()];
}

/** Maps each loaded export chunk to an analyzer chunk: by name, then by the
 * LocaleChoice content marker, then by nearest raw size. */
function mapChunks(exportScripts, candidates) {
  const free = new Set(candidates.map((c) => c.name));
  const mapping = [];
  const take = (script, chunk, basis) => {
    free.delete(chunk.name);
    mapping.push({ exportChunk: script.path, analyzerChunk: chunk.name, basis, exportBytes: script.measured, analyzerRawBytes: chunk.raw, rawDelta: script.measured - chunk.raw });
  };
  const pending = [];
  for (const script of exportScripts) {
    const byName = candidates.find((c) => c.name === script.path && free.has(c.name));
    if (byName) take(script, byName, "name");
    else pending.push(script);
  }
  for (const script of [...pending]) {
    const text = fs.readFileSync(path.join(SITE_OUT, script.path), "utf8");
    if (!text.includes(LOCALE_CHOICE_MARKER)) continue;
    const target = candidates.find((c) => free.has(c.name) && c.modules.some((m) => m.module === LOCALE_CHOICE_MODULE));
    if (target) {
      take(script, target, `content marker "${LOCALE_CHOICE_MARKER}" ↔ ${LOCALE_CHOICE_MODULE}`);
      pending.splice(pending.indexOf(script), 1);
    }
  }
  for (const script of pending.sort((a, b) => b.measured - a.measured)) {
    const options = candidates.filter((c) => free.has(c.name));
    if (!options.length) {
      mapping.push({ exportChunk: script.path, analyzerChunk: null, basis: "unmapped" });
      continue;
    }
    const best = options.reduce((b, c) => (Math.abs(c.raw - script.measured) < Math.abs(b.raw - script.measured) ? c : b));
    take(script, best, "nearest raw size");
  }
  return { mapping, unusedAnalyzerChunks: [...free] };
}

const attribution = perUrl.map((u) => {
  const candidates = analyzerChunks(u.route);
  const { mapping, unusedAnalyzerChunks } = mapChunks(u.js.external, candidates);
  const chunks = u.js.external.map((s) => {
    const m = mapping.find((x) => x.exportChunk === s.path);
    const a = candidates.find((c) => c.name === m?.analyzerChunk);
    const classes = a ? Object.keys(a.byClass) : [];
    const share = (cls) => (a ? (a.byClass[cls] ?? 0) / a.raw : 0);
    const transferred = s.transferred.median ?? 0;
    const gzip6 = s.estimated?.gzip6 ?? 0;
    return {
      path: s.path,
      analyzerChunk: m?.analyzerChunk ?? null,
      mappingBasis: m?.basis ?? "unmapped",
      composition: classes.length === 1 ? `single-origin-class (${classes[0]})` : classes.length ? "mixed" : "unknown",
      rawByOrigin: a?.byOrigin ?? {},
      rawByClass: a?.byClass ?? {},
      applicationModules: a?.modules ?? [],
      transferred,
      transferredFramework: Math.round(transferred * share("framework")),
      transferredApplication: Math.round(transferred * share("application")),
      transferredOther: Math.round(transferred * share("other")),
      gzip6,
      gzip6Framework: Math.round(gzip6 * share("framework")),
      gzip6Application: Math.round(gzip6 * share("application")),
    };
  });
  const mixed = chunks.filter((c) => c.composition === "mixed");
  const total = (key) => chunks.reduce((t, c) => t + c[key], 0);
  const baseline = total("transferredFramework");
  const mixedTransferred = mixed.reduce((t, c) => t + c.transferred, 0);
  const mixedFramework = mixed.reduce((t, c) => t + c.transferredFramework, 0);
  const localeChoiceRaw = candidates.flatMap((c) => c.modules).filter((m) => m.module === LOCALE_CHOICE_MODULE).reduce((t, m) => t + m.raw, 0);
  const localeChunk = chunks.find((c) => c.applicationModules.some((m) => m.module === LOCALE_CHOICE_MODULE));
  return {
    url: u.url,
    route: u.route,
    namesMatch: mapping.every((m) => m.basis === "name"),
    mapping,
    unusedAnalyzerChunks,
    chunks,
    totals: {
      transferred: total("transferred"),
      transferredFramework: baseline,
      transferredApplication: total("transferredApplication"),
      transferredOther: total("transferredOther"),
      gzip6: total("gzip6"),
      gzip6Framework: total("gzip6Framework"),
      gzip6Application: total("gzip6Application"),
    },
    baseline: {
      transferredFramework: baseline,
      rangeLow: baseline - mixedFramework,
      rangeHigh: baseline - mixedFramework + mixedTransferred,
      mixedChunks: mixed.length,
    },
    candidate: {
      allowance: CANDIDATE_ALLOWANCE,
      bytes: baseline + CANDIDATE_ALLOWANCE,
      currentTotal: total("transferred"),
      headroom: baseline + CANDIDATE_ALLOWANCE - total("transferred"),
      applicationShareExceedsAllowance: total("transferredApplication") > CANDIDATE_ALLOWANCE,
    },
    localeChoice: {
      moduleRaw: localeChoiceRaw,
      chunk: localeChunk?.path ?? null,
      chunkMeasured: u.js.external.find((s) => s.path === localeChunk?.path)?.measured ?? null,
      chunkTransferred: localeChunk?.transferred ?? null,
      chunkGzip6: localeChunk?.gzip6 ?? null,
    },
  };
});

// ---------------------------------------------------------------- fonts (CSS)
const fontFaces = [];
for (const f of fs.readdirSync(chunkDir).filter((x) => x.endsWith(".css"))) {
  const css = fs.readFileSync(path.join(chunkDir, f), "utf8");
  for (const m of css.matchAll(/@font-face\{([^}]*)\}/g)) {
    fontFaces.push({
      stylesheet: `/_next/static/chunks/${f}`,
      family: m[1].match(/font-family:([^;]+)/)?.[1] ?? null,
      src: m[1].match(/url\(([^)]+)\)/)?.[1] ?? null,
      display: m[1].match(/font-display:([^;]+)/)?.[1] ?? null,
      weight: m[1].match(/font-weight:([^;]+)/)?.[1] ?? null,
      sizeAdjust: m[1].match(/size-adjust:([^;]+)/)?.[1] ?? null,
    });
  }
}

// ---------------------------------------------------------------- write
const results = {
  spike: "6.8 SP-F2",
  evidenceClass: "LOCAL lab",
  note: "This machine, Lighthouse simulated throttling, local gzip-6 proxy in front of the unchanged option-B static host. Host-delivered: NOT RUN (4.4, 9.17, 9.13). Field: no data (NFR-PERF-2 has no data source).",
  units: "bytes (KiB = 1,024 B is derived in the evidence record); ms",
  sizeClasses: {
    measured: "raw bytes on disk",
    transferred: "Lighthouse transferSize on the local gzip-6 wire, body plus response headers (median of the URL's runs)",
    estimated: "offline node:zlib compression of the file: gzip level 6, gzip level 9, brotli quality 11",
  },
  generatedAt: new Date().toISOString(),
  environment: manifest.environment,
  lighthouseCommand: manifest.lighthouseCommand,
  runOrder: manifest.order,
  runWindow: { startedAt: manifest.startedAt, finishedAt: manifest.finishedAt },
  configSettings,
  configSettingsIdenticalAcrossRuns: configs.size === 1,
  proxyFidelity: {
    pass: fidelity.pass,
    paths: fidelity.rows.map((r) => ({ path: r.path, status: r.status, encoding: r.encoding, bodyBytes: r.bodyBytes, wireBytes: r.wireBytes, pass: r.pass })),
  },
  perUrl,
  offlineCompression: offline,
  attribution: {
    class: "approximate",
    basis: "next analyze export graph from `pnpm check:bundle`; analyzer part sizes are raw (uncompressed) module bytes; transferred bytes are apportioned per chunk by raw origin share",
    frameworkOrigins: [...FRAMEWORK],
    applicationOrigins: [...APPLICATION],
    perUrl: attribution,
  },
  nfrPerf3: {
    check: "tooling/check-public-bundle.mjs checkGraph on the same analyzer graph (pnpm check:bundle)",
    pass: bundleCheck.violations.length === 0,
    routes: bundleCheck.routes,
    browserOrigins: bundleCheck.origins,
    violations: bundleCheck.violations,
  },
  fontFaces,
  runs,
};
fs.writeFileSync(path.join(here, "results.json"), `${JSON.stringify(results, null, 2)}\n`);
console.log(
  `results.json: ${runs.length} runs, ${runs.filter((r) => r.clean).length} clean; ` +
    perUrl.map((u) => `${u.url} ${u.cleanRuns}/${u.runs}`).join(", "),
);
