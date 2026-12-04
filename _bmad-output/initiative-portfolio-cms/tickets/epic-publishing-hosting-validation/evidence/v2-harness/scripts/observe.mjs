// External observation of the production hostname (unauthenticated GETs, no
// cookies, redirects not followed). No token is ever used here.
//
//   node observe.mjs poll --version <N> --out <observation.json> [--t0 <ms>] [--deploy <deploy.json>] [--timings <timings.jsonl>]
//        Deploy job, after promotion: polls version.json and the changed page
//        with a cache-buster every success.pollIntervalMs until both show >= N.
//        Success only at or before T0 + success.timeoutMinutes (start +
//        timeout without T0); after that it keeps polling up to
//        success.recoveryPollMinutes for a late sighting (recovery latency).
//        Writes observation.json (ms markers, ImageVersion, clock offset).
//        Exits 1 on timeout, so a failed attempt is visible.
//        Host: https://$CF_PAGES_PROJECT.pages.dev.
//   node observe.mjs targets --deployments <deployments.json> --out <targets.json>
//        Builds a probe targets file (production + every listed deployment URL).
//   node observe.mjs probe --targets <targets.json> --paths <p1,p2,…> --label <label> --out <file>
//        [--seconds <s> --interval <ms>] [--max-seconds <cap>]
//        Removal and warm-up observer (Mac and runner): each host × path, with
//        and without a cache-buster, recording status and cache headers.
//        Prints status transitions only; the output is redacted to
//        placeholders and refused if a real identifier survives.
import fs from "node:fs";
import { parseArgs } from "node:util";
import { clockOffset, config, readJson, readJsonl, redactor, setOutput, summary, writeJson } from "../lib/common.mjs";
import { observationOutcome } from "../lib/stats.mjs";

const cfg = config();
const CACHE_HEADERS = ["cache-control", "age", "cf-cache-status", "content-type", "etag", "last-modified", "expires", "x-robots-tag"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));


async function get(url) {
  const startMs = Date.now();
  try {
    const res = await fetch(url, { redirect: "manual", headers: { "user-agent": "v2-observe" } });
    const body = res.status === 200 ? await res.text() : (await res.arrayBuffer(), "");
    const headers = Object.fromEntries(CACHE_HEADERS.filter((h) => res.headers.has(h)).map((h) => [h, res.headers.get(h)]));
    return { startMs, endMs: Date.now(), status: res.status, body, headers, location: res.headers.get("location") };
  } catch (e) {
    return { startMs, endMs: Date.now(), status: `error:${e.cause?.code ?? e.name}`, body: "", headers: {} };
  }
}

const versionOf = (r) => {
  try {
    return r.status === 200 ? JSON.parse(r.body).contentVersion : null;
  } catch {
    return null;
  }
};
const pageVersionOf = (r) => {
  const m = /Synthetic content version (\d+)\./.exec(r.body ?? "");
  return m ? Number(m[1]) : null;
};

async function poll(values) {
  // V2_BASE_URL overrides the host for a local smoke test only.
  const project = process.env.CF_PAGES_PROJECT;
  if (!project && !process.env.V2_BASE_URL) throw new Error("CF_PAGES_PROJECT is not set");
  const base = process.env.V2_BASE_URL ?? `https://${project}.pages.dev`;
  const version = Number(values.version);
  const startMs = Date.now();
  const t0Ms = values.t0 ? Number(values.t0) : null;
  const deadlineMs = (t0Ms ?? startMs) + cfg.success.timeoutMinutes * 60_000;
  const changedPath = `/en/work/${cfg.workload.changedSlug}/`;
  const obs = {
    version,
    t0Ms,
    raisedAtMs: values.raised ? Number(values.raised) : null,
    pollStartMs: startMs,
    pollIntervalMs: cfg.success.pollIntervalMs,
    imageVersion: process.env.ImageVersion ?? null,
    runnerOs: process.env.ImageOS ?? null,
    clockOffset: clockOffset(),
    deploy: values.deploy && fs.existsSync(values.deploy) ? readJson(values.deploy) : null,
    gates: values.timings && fs.existsSync(values.timings) ? readJsonl(values.timings) : [],
    versionFirstMs: null,
    pageFirstMs: null,
    tVisibleMs: null,
    polls: 0,
    newerSeen: false,
  };
  // Past the deadline, keep polling briefly for the recovery latency (the
  // attempt stays failed), never past the cap inside the job timeout.
  const pollEndCapMs = Math.min(
    Math.max(deadlineMs, startMs) + cfg.success.recoveryPollMinutes * 60_000,
    startMs + cfg.success.maxPollMinutes * 60_000,
  );
  obs.deadlineMs = deadlineMs;
  let firstHeaders = null;
  for (let i = 0; Date.now() < pollEndCapMs; i += 1) {
    const buster = `v2cb=${Date.now()}-${i}`;
    const [v, p] = await Promise.all([get(`${base}/version.json?${buster}`), get(`${base}${changedPath}?${buster}`)]);
    obs.polls += 1;
    const vv = versionOf(v);
    const pv = pageVersionOf(p);
    if (obs.versionFirstMs === null && vv !== null && vv >= version) obs.versionFirstMs = v.endMs;
    if (obs.pageFirstMs === null && pv !== null && pv >= version) obs.pageFirstMs = p.endMs;
    if ((vv ?? 0) > version || (pv ?? 0) > version) obs.newerSeen = true;
    if (obs.versionFirstMs !== null && obs.pageFirstMs !== null) {
      firstHeaders = { versionJson: v.headers, page: p.headers };
      break;
    }
    await sleep(Math.max(0, cfg.success.pollIntervalMs - (Date.now() - v.startMs)));
  }
  obs.pollEndMs = Date.now();
  obs.headersAtVisible = firstHeaders;
  const seenMs = obs.versionFirstMs !== null && obs.pageFirstMs !== null ? Math.max(obs.versionFirstMs, obs.pageFirstMs) : null;
  Object.assign(obs, observationOutcome({ seenMs, deadlineMs, t0Ms }));
  obs.latencyFromRaiseMs = obs.tVisibleMs !== null && obs.raisedAtMs !== null ? obs.tVisibleMs - obs.raisedAtMs : null;
  writeJson(values.out, obs);
  const line = `Observe: cv=${version} ${obs.outcome}${obs.latencyMs !== null ? `, T_visible - T0 = ${obs.latencyMs} ms` : ""}${obs.lateVisibleMs !== null && t0Ms !== null ? `, seen late at T0 + ${obs.lateVisibleMs - t0Ms} ms` : ""} after ${obs.polls} polls`;
  console.log(line);
  summary(`- ${line}`);
  setOutput("outcome", obs.outcome);
  if (obs.outcome !== "success") process.exitCode = 1;
}

function targets(values) {
  const d = readJson(values.deployments);
  const hosts = { "<site>": d.productionUrl };
  for (const dep of d.deployments) if (dep.url) hosts[dep.placeholder] = dep.url;
  writeJson(values.out, { hosts, redactCheck: d.redactCheck });
  console.log(`targets: ${Object.keys(hosts).length} hosts (${Object.keys(hosts).join(", ")})`);
}

/**
 * A redirect target as a class, never the URL (an Access login URL carries
 * the team domain and a key id): access | same-host | external, or null.
 */
export function locationClass(location, base, hosts) {
  if (!location) return null;
  if (/cloudflareaccess\.com|\/cdn-cgi\/access\//i.test(location)) return "access";
  let target;
  try {
    target = new URL(location, base);
  } catch {
    return "external";
  }
  return hosts.some(([, url]) => new URL(url).host === target.host) ? "same-host" : "external";
}

async function probe(values) {
  const t = readJson(values.targets);
  const hosts = Object.entries(t.hosts);
  const redact = redactor(hosts.flatMap(([placeholder, url]) => [[new URL(url).origin, placeholder], [new URL(url).host, placeholder]]));
  const secrets = [...hosts.map(([, url]) => new URL(url).host), ...(t.redactCheck ?? [])].filter(Boolean);
  const paths = values.paths.split(",").filter(Boolean);
  const seconds = Math.min(Number(values.seconds ?? 0), Number(values["max-seconds"] ?? Infinity));
  const interval = Number(values.interval ?? cfg.removal.observerPollMs);
  const endMs = Date.now() + seconds * 1000;
  const rows = [];
  const last = new Map();
  for (let i = 0; ; i += 1) {
    const iterStart = Date.now();
    const batch = [];
    for (const [placeholder, base] of hosts) {
      for (const p of paths) {
        for (const busted of [false, true]) {
          const url = new URL(p, base);
          if (busted) url.searchParams.set("v2cb", `${Date.now()}-${i}`);
          batch.push(
            get(url).then((r) => ({
              at: new Date(r.endMs).toISOString(),
              atMs: r.endMs,
              iteration: i,
              host: placeholder,
              path: p,
              cacheBuster: busted,
              status: r.status,
              headers: r.headers,
              location: locationClass(r.location, base, hosts),
              contentVersion: p.endsWith("version.json") ? versionOf(r) : undefined,
            })),
          );
        }
      }
    }
    for (const row of await Promise.all(batch)) {
      rows.push(row);
      const key = `${row.host} ${row.path} ${row.cacheBuster ? "cb" : "plain"}`;
      const state = `${row.status} ${row.headers["cf-cache-status"] ?? "-"}${row.location ? ` → ${row.location}` : ""}`;
      if (last.get(key) !== state) console.log(`${row.at} ${key}: ${state}`);
      last.set(key, state);
    }
    if (Date.now() >= endMs) break;
    await sleep(Math.max(0, interval - (Date.now() - iterStart)));
  }
  const output = JSON.stringify({ label: values.label, clockOffset: clockOffset(), interval, rows }, null, 2);
  const safe = redact(output);
  if (secrets.some((s) => safe.includes(s))) throw new Error("Refusing to write: a real identifier survived redaction");
  fs.writeFileSync(values.out, safe + "\n");
  console.log(`probe ${values.label}: ${rows.length} observations written`);
}

const [cmd, ...rest] = process.argv.slice(2);
const { values } = parseArgs({
  args: rest,
  options: {
    version: { type: "string" },
    t0: { type: "string" },
    raised: { type: "string" },
    deploy: { type: "string" },
    timings: { type: "string" },
    out: { type: "string" },
    deployments: { type: "string" },
    targets: { type: "string" },
    paths: { type: "string" },
    label: { type: "string" },
    seconds: { type: "string" },
    interval: { type: "string" },
    "max-seconds": { type: "string" },
  },
});
if (cmd === "poll") await poll(values);
else if (cmd === "targets") targets(values);
else if (cmd === "probe") await probe(values);
else throw new Error("commands: poll | targets | probe");
