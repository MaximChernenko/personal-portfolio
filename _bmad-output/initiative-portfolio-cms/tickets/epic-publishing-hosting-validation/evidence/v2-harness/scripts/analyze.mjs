// Turns the ledger (state branch ledger.jsonl, downloaded to .state/) into the
// evidence numbers: run table, success rate, nearest-rank p50/p95 with the
// median's order-statistic interval (cache-on successes; cache-off apart),
// failed attempts with recovery latency, distorted attempts, the step
// breakdown, gate times, the calendar rule, skipped ticks, schedule delay,
// dropped triggers (no tick run at all) apart from unrecorded ticks (a
// scheduled run billed but no tick record), and billed minutes. Values stay unrounded in the JSON; the Markdown shows ms.
//
//   node analyze.mjs report --ledger .state/ledger.jsonl [--json .state/results.json]
//   node analyze.mjs projection --cumulative <min> --per-attempt-on <min> --per-attempt-off <min> [--reserve <min>]
//   node analyze.mjs scenario-gate --ledger .state/ledger.jsonl --cost <min> --pending <min> --cleanup <min>
//        (exit 1 when the scenario would leave the pending scenarios or cleanup unfunded)
import { parseArgs } from "node:util";
import { config, readJsonl, writeJson } from "../lib/common.mjs";
import { calendarRule, projection, reserveMinutes, scenarioAllowed } from "../lib/guard.mjs";
import { latencySummary, nearestRank, recoveryLatencyMs } from "../lib/stats.mjs";
import { ledgerState } from "./collect.mjs";

const cfg = config();

// The latest cron slot (cfg.schedule.cron, of the form "M */H * * *") at or before t.
export function slotAtOrBefore(t) {
  const [minute, hourField] = cfg.schedule.cron.split(" ");
  const step = Number(hourField.split("/")[1]);
  const d = new Date(t);
  const slot = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), Math.floor(d.getUTCHours() / step) * step, Number(minute));
  return slot <= t ? slot : slot - step * 3_600_000;
}

function segments(o, a) {
  const obs = o.observation ?? {};
  const deploy = obs.deploy ?? {};
  const job = (name) => o.timeline?.find((j) => j.job === name && j.runAttempt === 1);
  const dur = (j) => (j?.startedMs && j?.completedMs ? j.completedMs - j.startedMs : null);
  const firstJob = Math.min(...(o.timeline ?? []).map((j) => j.startedMs).filter(Boolean));
  const seg = {
    dispatchCall: a.dispatchReturnedMs - a.t0Ms,
    t0ToRunCreated: o.runCreatedMs ? o.runCreatedMs - a.t0Ms : null,
    t0ToFirstJob: Number.isFinite(firstJob) ? firstJob - a.t0Ms : null,
    decideJob: dur(job("decide")),
    buildJob: dur(job("build")),
    deployJob: dur(job("deploy")),
    checkToPromotion: deploy.wranglerEndMs && deploy.checkEndMs ? deploy.wranglerEndMs - deploy.checkEndMs : null,
    upload: deploy.wranglerEndMs && deploy.wranglerStartMs ? deploy.wranglerEndMs - deploy.wranglerStartMs : null,
    promotionToVisible: obs.tVisibleMs && deploy.wranglerEndMs ? obs.tVisibleMs - deploy.wranglerEndMs : null,
  };
  for (const g of obs.gates ?? []) seg[`gate:${g.gate}`] = g.ms;
  for (const j of o.timeline ?? []) {
    if (j.runAttempt !== 1) continue;
    for (const [name, s, e] of j.steps ?? []) if (s && e) seg[`step:${j.job}/${name}`] = e - s;
  }
  return seg;
}

function report(values) {
  const records = readJsonl(values.ledger);
  const outcomes = new Map(records.filter((r) => r.type === "outcome").map((r) => [r.attemptId, r]));
  const attempts = records.filter((r) => r.type === "attempt" && !r.dryRun);
  const rows = attempts.map((a) => {
    const o = outcomes.get(a.attemptId) ?? { outcome: "pending" };
    return {
      attemptId: a.attemptId,
      cache: a.cache,
      version: a.version,
      t0: new Date(a.t0Ms).toISOString(),
      t0Ms: a.t0Ms,
      outcome: o.outcome,
      cause: o.cause ?? null,
      distorted: Boolean(o.distorted),
      latencyMs: o.observation?.latencyMs ?? null,
      tVisibleMs: o.observation?.tVisibleMs ?? null,
      imageVersion: o.observation?.imageVersion ?? null,
      clockOffsetS: o.observation?.clockOffset?.seconds ?? null,
      segments: o.observation ? segments(o, a) : null,
    };
  });
  // Recovery latency of a failed attempt: its T0 to the first observation of an
  // equal or newer version, from any run, its own late sighting included.
  const sightings = records
    .filter((r) => r.type === "outcome" && r.observation)
    .flatMap((r) => [r.observation.tVisibleMs, r.observation.lateVisibleMs].filter(Boolean).map((atMs) => ({ version: r.observation.version, atMs })));
  for (const row of rows.filter((r) => r.outcome === "failed")) row.recoveryLatencyMs = recoveryLatencyMs(row, sightings);
  // Distorted attempts are kept and flagged (never dropped); a second summary excludes them.
  const pick = (cache, withDistorted = true) =>
    rows.filter((r) => r.cache === cache && r.outcome === "success" && (withDistorted || !r.distorted)).map((r) => r.latencyMs);
  const breakdown = {};
  for (const r of rows.filter((x) => x.cache === "on" && x.outcome === "success" && x.segments)) {
    for (const [k, v] of Object.entries(r.segments)) if (v !== null) (breakdown[k] ??= []).push(v);
  }
  const steps = Object.fromEntries(
    Object.entries(breakdown).map(([k, v]) => [k, { n: v.length, p50: nearestRank(v, 50)?.value ?? null, p95: nearestRank(v, 95)?.value ?? null }]),
  );
  const ticks = records.filter((r) => r.type === "tick" && r.event === "schedule");
  const billing = new Map(records.filter((r) => r.type === "billing").map((r) => [r.runId, r]));
  const slots = new Set(ticks.map((t) => slotAtOrBefore(t.startedMs)));
  // A scheduled tick run that completed (billed) but left no tick record is unrecorded, not dropped.
  // Skipped runs before arming (G3) bill 0 minutes and are not ticks.
  const runSlots = new Set(
    [...billing.values()].filter((b) => b.workflow === "v2-scheduler.yml" && b.event === "schedule" && b.createdMs && b.minutes > 0).map((b) => slotAtOrBefore(b.createdMs)),
  );
  const dropped = [];
  const unrecordedTicks = [];
  const allSlots = [...slots, ...runSlots];
  if (allSlots.length) {
    const step = Number(cfg.schedule.cron.split(" ")[1].split("/")[1]) * 3_600_000;
    for (let s = Math.min(...allSlots); s <= Math.max(...allSlots); s += step) {
      if (slots.has(s)) continue;
      (runSlots.has(s) ? unrecordedTicks : dropped).push(new Date(s).toISOString());
    }
  }
  const calendar = calendarRule(
    rows.filter((r) => r.cache === "on" && r.outcome === "success").map((r) => r.t0Ms),
    cfg.calendarRule,
  );
  const byWorkflow = {};
  for (const b of billing.values()) byWorkflow[b.workflow] = (byWorkflow[b.workflow] ?? 0) + b.minutes;
  const result = {
    attempts: rows.length,
    successRate: {
      on: rate(rows.filter((r) => r.cache === "on")),
      off: rate(rows.filter((r) => r.cache === "off")),
    },
    latencyCacheOn: latencySummary(pick("on")),
    latencyCacheOff: latencySummary(pick("off")),
    latencyCacheOnExcludingDistorted: latencySummary(pick("on", false)),
    failed: rows.filter((r) => r.outcome === "failed").map(({ attemptId, cause, recoveryLatencyMs, distorted }) => ({ attemptId, cause, recoveryLatencyMs, distorted })),
    distorted: rows.filter((r) => r.distorted).map((r) => r.attemptId),
    calendarRule: calendar,
    steps,
    ticks: {
      scheduled: ticks.length,
      skipped: ticks.filter((t) => t.decision?.action === "skip").length,
      scheduleDelayMs: latencySummary(ticks.map((t) => t.startedMs - slotAtOrBefore(t.startedMs)), Infinity),
      dropped,
      unrecordedTicks,
    },
    billedMinutes: { total: [...billing.values()].reduce((s, b) => s + b.minutes, 0), byWorkflow, cap: cfg.caps.billedMinutes },
    stop: records.findLast((r) => r.type === "stop") ?? null,
    resolution: "≈1 s poll interval + 1 s jobs-API timestamps + measured runner clock offset",
    rows,
  };
  if (values.json) writeJson(values.json, result);
  const s = (v) => (v === null || v === undefined ? "–" : `${v} ms`);
  console.log("| attempt | cache | T0 (UTC) | outcome | T_visible − T0 | distorted | cause |\n|---|---|---|---|---|---|---|");
  for (const r of rows) console.log(`| ${r.attemptId} | ${r.cache} | ${r.t0} | ${r.outcome} | ${s(r.latencyMs)} | ${r.distorted ? "yes" : ""} | ${r.cause ?? ""} |`);
  const l = result.latencyCacheOn;
  console.log(`\ncache-on successes n=${l.n}: p50 ${s(l.p50?.value)} (rank ${l.p50?.rank}), p95 ${s(l.p95?.value)} (rank ${l.p95?.rank}); median 95% CI ${l.medianInterval.available ? `${l.medianInterval.lower}–${l.medianInterval.upper} ms (ranks ${l.medianInterval.lowerRank}–${l.medianInterval.upperRank})` : l.medianInterval.reason}; p50 <= 60000 ms: ${l.p50WithinBudget}, p95 <= 60000 ms: ${l.p95WithinBudget}`);
  console.log(`calendar rule (successful cache-on runs): ${calendar.met ? "met" : "NOT met"}; checks ${JSON.stringify(calendar.checks)}; ${calendar.distinctDates} UTC dates, windows ${JSON.stringify(calendar.windows)}`);
  console.log(`billed minutes: ${result.billedMinutes.total} of ${cfg.caps.billedMinutes}; dropped triggers: ${dropped.length}; unrecorded ticks: ${unrecordedTicks.length}; skipped ticks: ${result.ticks.skipped}`);
}

function rate(rows) {
  const done = rows.filter((r) => r.outcome !== "pending");
  return { attempts: done.length, successes: done.filter((r) => r.outcome === "success").length, value: done.length ? done.filter((r) => r.outcome === "success").length / done.length : null };
}

const [cmd, ...rest] = process.argv.slice(2);
const { values } = parseArgs({
  args: rest,
  options: {
    ledger: { type: "string" },
    json: { type: "string" },
    cumulative: { type: "string" },
    "per-attempt-on": { type: "string" },
    "per-attempt-off": { type: "string" },
    reserve: { type: "string" },
    cost: { type: "string" },
    pending: { type: "string" },
    cleanup: { type: "string" },
  },
});
if (cmd === "report") report(values);
else if (cmd === "projection") {
  const p = projection(
    {
      cumulativeMinutes: Number(values.cumulative),
      perAttemptOn: Number(values["per-attempt-on"]),
      perAttemptOff: Number(values["per-attempt-off"]),
      reserve: values.reserve ? Number(values.reserve) : reserveMinutes(cfg.budget),
    },
    cfg,
  );
  console.log(JSON.stringify(p, null, 2));
  if (!p.fits) {
    console.log("Does not fit: report the options to the Owner at G3; do not enable the schedule. Nothing is raised automatically.");
    process.exitCode = 1;
  }
} else if (cmd === "scenario-gate") {
  const cumulativeMinutes = ledgerState(readJsonl(values.ledger)).billedMinutes;
  const gate = scenarioAllowed(
    { cumulativeMinutes, scenarioCost: Number(values.cost), pendingCosts: Number(values.pending), cleanupCost: Number(values.cleanup) },
    cfg,
  );
  console.log(JSON.stringify({ cumulativeMinutes, scenarioCost: Number(values.cost), ...gate }));
  if (!gate.allowed) {
    console.log("Not allowed: the pending scenarios and cleanup would no longer be funded. Cleanup has priority.");
    process.exitCode = 1;
  }
} else throw new Error("commands: report | projection | scenario-gate");
