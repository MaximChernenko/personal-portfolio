// Local cross-check watcher (Owner's Mac, 3 runs; Design Notes, Timing).
// Polls the production version.json with a cache-buster every --interval ms
// (default 1000) and prints only version transitions with the local time.
// The local clock offset is read once from `sntp` (macOS) and recorded.
// Hostname from the gitignored .state/targets.json ("<site>"), written by
// `observe.mjs targets` from a `v2-ops list` artifact; nothing identifying is
// printed or written.
//
//   node scripts/watch.mjs --label <attempt> [--seconds 1200] [--interval 1000]
//   → .state/watch-<label>.json
import { spawnSync } from "node:child_process";
import path from "node:path";
import { parseArgs } from "node:util";
import { STATE_DIR, readJson, writeJson } from "../lib/common.mjs";

const { values } = parseArgs({
  options: { label: { type: "string" }, seconds: { type: "string", default: "1200" }, interval: { type: "string", default: "1000" }, targets: { type: "string" } },
});
if (!values.label || !/^[\w.-]+$/.test(values.label)) throw new Error("--label ([A-Za-z0-9_.-]) is required");
const targets = readJson(values.targets ?? path.join(STATE_DIR, "targets.json"));
const base = targets.hosts["<site>"];
if (!base) throw new Error("targets.json has no <site>");

function localOffset() {
  const res = spawnSync("sntp", ["time.apple.com"], { encoding: "utf8", timeout: 15_000 });
  const m = /([+-]\d+\.\d+)\s*\+\/-/.exec(res.stdout ?? "");
  return m ? { seconds: Number(m[1]), source: "sntp time.apple.com" } : { seconds: null, source: "sntp unavailable" };
}

const offset = localOffset();
console.log(`watch ${values.label}: local clock offset ${offset.seconds ?? "unknown"} s (${offset.source})`);
const transitions = [];
let last;
const end = Date.now() + Number(values.seconds) * 1000;
for (let i = 0; Date.now() < end; i += 1) {
  const start = Date.now();
  let state;
  try {
    const res = await fetch(new URL(`/version.json?v2cb=${start}-${i}`, base), { redirect: "manual", headers: { "user-agent": "v2-watch" } });
    state = res.status === 200 ? `cv=${(await res.json()).contentVersion}` : `HTTP ${res.status}`;
  } catch (e) {
    state = `error:${e.cause?.code ?? e.name}`;
  }
  if (state !== last) {
    const at = Date.now();
    transitions.push({ atMs: at, at: new Date(at).toISOString(), state });
    console.log(`${new Date(at).toISOString()} <site>/version.json ${state}`);
    last = state;
  }
  await new Promise((r) => setTimeout(r, Math.max(0, Number(values.interval) - (Date.now() - start))));
}
writeJson(path.join(STATE_DIR, `watch-${values.label}.json`), { label: values.label, clockOffset: offset, intervalMs: Number(values.interval), transitions });
console.log(`watch ${values.label}: ${transitions.length} transitions written`);
