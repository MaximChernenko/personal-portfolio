import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  calendarEndMs,
  calendarRule,
  decideTick,
  itemizedReserve,
  nextRunEstimate,
  overlapGuard,
  projection,
  scenarioAllowed,
} from "../lib/guard.mjs";

const liveCfg = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "config.json"), "utf8"));
// The rule tests use the planning values; the measured G2 values are tested separately below.
const cfg = {
  ...liveCfg,
  calendar: { ...liveCfg.calendar, stopDate: null },
  budget: {
    ...liveCfg.budget,
    measuredPerAttemptCacheOn: null,
    measuredPerAttemptCacheOff: null,
    reserve: { ...liveCfg.budget.reserve, measuredMinutes: null },
  },
};
const rule = cfg.calendarRule;
const at = (iso) => Date.parse(iso);

// The real cron (23 */3 * * *) from 2026-12-10 12:23 UTC: 20 slots over 3 dates.
function cronSlots(count, startIso = "2026-12-10T12:23:00Z") {
  return Array.from({ length: count }, (_, i) => at(startIso) + i * 3 * 3_600_000);
}

const attempt = (t0Ms, outcome = "success", cache = "on") => ({ attemptId: `a${t0Ms}`, cache, t0Ms, outcome });
const base = { attempts: [], billedMinutes: 0, largestAttemptMinutes: null, cacheOffDryRunMinutes: null, firstTickMs: null, stopped: null };
const quiet = { nowMs: at("2026-12-10T12:23:30Z"), activeSyncRuns: 0, otherTicksRunning: 0 };

test("calendar rule: 20 cron-slot runs over 3 dates in all 4 windows meet it", () => {
  const r = calendarRule(cronSlots(20), rule);
  assert.equal(r.met, true, JSON.stringify(r.checks));
  assert.equal(r.distinctDates, 3);
  assert.equal(r.qualifyingWindows, 4);
  assert.equal(r.minGapMinutes, 180);
});

test("calendar rule: each condition fails on its own", () => {
  assert.equal(calendarRule(cronSlots(19), rule).checks.count, false);
  // Spacing under 15 minutes.
  const close = [...cronSlots(19), cronSlots(19)[18] + 10 * 60_000];
  assert.equal(calendarRule(close, rule).checks.spacing, false);
  // On the hour.
  const onHour = [...cronSlots(19), at("2026-12-13T03:00:00Z")];
  assert.equal(calendarRule(onHour, rule).checks.notOnTheHour, false);
  // Nine runs in one UTC day.
  const day = Array.from({ length: 9 }, (_, i) => at("2026-12-11T00:23:00Z") + i * 2.5 * 3_600_000);
  assert.equal(calendarRule([...cronSlots(4), ...day, ...cronSlots(8, "2026-12-12T00:23:00Z")], rule).checks.perDay, false);
  // Two dates only: 20 runs, 16 minutes apart... confined to one afternoon each.
  const twoDates = [
    ...Array.from({ length: 10 }, (_, i) => at("2026-12-10T00:23:00Z") + i * 2.3 * 3_600_000),
    ...Array.from({ length: 10 }, (_, i) => at("2026-12-11T00:23:00Z") + i * 2.3 * 3_600_000),
  ];
  assert.equal(calendarRule(twoDates, rule).checks.dates, false);
  // Only two windows used (12:00–24:00 UTC), over three dates.
  const afternoons = [0, 1, 2].flatMap((d) =>
    [12, 13, 14, 15, 18, 19, 20].map((h) => at(`2026-12-1${d}T${String(h).padStart(2, "0")}:23:00Z`)),
  );
  const w = calendarRule(afternoons, rule);
  assert.equal(w.checks.count, true);
  assert.equal(w.checks.windows, false);
  assert.equal(w.met, false);
});

test("overlap guard: a queued or running v2-sync run or another tick skips", () => {
  assert.deepEqual(overlapGuard({ activeSyncRuns: 0, otherTicksRunning: 0 }), { skip: false });
  assert.equal(overlapGuard({ activeSyncRuns: 1 }).skip, true);
  assert.equal(overlapGuard({ activeSyncRuns: 0, otherTicksRunning: 1 }).skip, true);
  const d = decideTick(base, { ...quiet, activeSyncRuns: 1 }, cfg);
  assert.equal(d.action, "skip");
});

test("tick: dispatches cache-on until the rule is met, then cache-off, then stops complete", () => {
  assert.deepEqual(
    [decideTick(base, quiet, cfg).action, decideTick(base, quiet, cfg).cache],
    ["dispatch", "on"],
  );
  const twenty = cronSlots(20).map((t) => attempt(t));
  const s = { ...base, attempts: twenty, billedMinutes: 200, largestAttemptMinutes: 9, firstTickMs: twenty[0].t0Ms };
  const off = decideTick(s, { ...quiet, nowMs: at("2026-12-13T00:30:00Z") }, cfg);
  assert.equal(off.action, "dispatch");
  assert.equal(off.cache, "off");
  const offRuns = cronSlots(5, "2026-12-13T00:23:00Z").map((t) => attempt(t, "success", "off"));
  const done = decideTick({ ...s, attempts: [...twenty, ...offRuns] }, { ...quiet, nowMs: at("2026-12-13T15:30:00Z") }, cfg);
  assert.equal(done.action, "stop");
  assert.match(done.reason, /^complete/);
});

test("tick: failed attempts count towards the attempt cap of 35", () => {
  const attempts = cronSlots(35).map((t, i) => attempt(t, i % 2 ? "failed" : "success"));
  const d = decideTick({ ...base, attempts, firstTickMs: attempts[0].t0Ms, largestAttemptMinutes: 1, billedMinutes: 100 }, { ...quiet, nowMs: at("2026-12-15T00:00:00Z") }, cfg);
  assert.equal(d.action, "stop");
  assert.match(d.reason, /^attempt cap: 35 of 35/);
});

test("tick: calendar cap at first tick + 14 days, or the earlier config stop date", () => {
  const first = at("2026-12-10T12:23:00Z");
  const s = { ...base, attempts: [attempt(first)], firstTickMs: first, largestAttemptMinutes: 9, billedMinutes: 9 };
  assert.equal(decideTick(s, { ...quiet, nowMs: first + 14 * 86_400_000 - 1 }, cfg).action, "dispatch");
  const d = decideTick(s, { ...quiet, nowMs: first + 14 * 86_400_000 }, cfg);
  assert.equal(d.action, "stop");
  assert.match(d.reason, /^calendar cap/);
  const withStop = { ...cfg, calendar: { stopDate: "2026-12-20T00:00:00Z" } };
  assert.equal(calendarEndMs(first, withStop), at("2026-12-20T00:00:00Z"));
  assert.equal(decideTick(s, { ...quiet, nowMs: at("2026-12-20T00:00:00Z") }, withStop).action, "stop");
});

test("budget: stops before the ceiling when cumulative + largest run would cross it", () => {
  const ceiling = cfg.caps.billedMinutes - cfg.budget.reserve.planningMinutes; // 320
  assert.equal(ceiling, 320);
  const s = { ...base, attempts: [attempt(at("2026-12-10T12:23:00Z"))], largestAttemptMinutes: 10, firstTickMs: at("2026-12-10T12:23:00Z") };
  assert.equal(decideTick({ ...s, billedMinutes: 310 }, quiet, cfg).action, "dispatch"); // 310 + 10 = 320
  const stop = decideTick({ ...s, billedMinutes: 311 }, quiet, cfg); // 321 > 320, though 311 < 320
  assert.equal(stop.action, "stop");
  assert.match(stop.reason, /^budget: 311 billed \+ 10 next-run estimate > 320/);
});

test("budget: the measured reserve replaces the planning value; nothing is raised", () => {
  const measured = { ...cfg, budget: { ...cfg.budget, reserve: { ...cfg.budget.reserve, measuredMinutes: 150 } } };
  const s = { ...base, attempts: [], largestAttemptMinutes: 10, billedMinutes: 291 };
  assert.equal(decideTick(s, quiet, measured).action, "stop"); // ceiling 300
  assert.equal(decideTick({ ...s, billedMinutes: 290 }, quiet, measured).action, "dispatch");
});

test("budget: in the cache-off phase the estimate is the larger of the largest run and the cache-off dry run", () => {
  assert.equal(nextRunEstimate({ largestAttemptMinutes: 9, cacheOffDryRunMinutes: 14 }, "cache-off", cfg.budget), 14);
  assert.equal(nextRunEstimate({ largestAttemptMinutes: 9, cacheOffDryRunMinutes: 14 }, "cache-on", cfg.budget), 9);
  assert.equal(nextRunEstimate({ largestAttemptMinutes: 16, cacheOffDryRunMinutes: 14 }, "cache-off", cfg.budget), 16);
  assert.equal(nextRunEstimate({ largestAttemptMinutes: null, cacheOffDryRunMinutes: null }, "cache-on", cfg.budget), 9);
  const twenty = cronSlots(20).map((t) => attempt(t));
  const s = { ...base, attempts: twenty, largestAttemptMinutes: 9, cacheOffDryRunMinutes: 14, billedMinutes: 307, firstTickMs: twenty[0].t0Ms };
  const now = { ...quiet, nowMs: at("2026-12-13T00:30:00Z") };
  assert.equal(decideTick(s, now, cfg).action, "stop"); // 307 + 14 > 320
  assert.equal(decideTick({ ...s, billedMinutes: 306 }, now, cfg).cache, "off");
});

test("a stopped scheduler stays a no-op", () => {
  const d = decideTick({ ...base, attempts: [], stopped: { reason: "budget" } }, quiet, cfg);
  assert.equal(d.action, "noop");
});

test("reserve: itemized planning items plus the 15 % margin give 130", () => {
  assert.equal(itemizedReserve(cfg.budget.reserve), cfg.budget.reserve.planningMinutes);
});

test("projection: 20 + 1 failed cache-on + 5 cache-off + reserve against 450", () => {
  const fits = projection({ cumulativeMinutes: 30, perAttemptOn: 9, perAttemptOff: 12, reserve: 130 }, cfg);
  assert.equal(fits.total, 30 + 21 * 9 + 5 * 12 + 130); // 409
  assert.equal(fits.fits, true);
  const tight = projection({ cumulativeMinutes: 40, perAttemptOn: 11, perAttemptOff: 14, reserve: 130 }, cfg);
  assert.equal(tight.total, 40 + 231 + 70 + 130); // 471
  assert.equal(tight.fits, false);
});

test("scenario gate keeps the pending scenarios and cleanup funded", () => {
  assert.equal(scenarioAllowed({ cumulativeMinutes: 400, scenarioCost: 9, pendingCosts: 35, cleanupCost: 3 }, cfg).allowed, true); // 409 <= 412
  assert.equal(scenarioAllowed({ cumulativeMinutes: 404, scenarioCost: 9, pendingCosts: 35, cleanupCost: 3 }, cfg).allowed, false);
});

test("G2 measured config: reserve 99 gives a 351-minute latency ceiling; next-run estimate 5 before any attempt", () => {
  assert.equal(liveCfg.budget.reserve.measuredMinutes, 99);
  const s = { ...base, attempts: [] };
  assert.equal(nextRunEstimate(s, "cache-on", liveCfg.budget), 5);
  assert.equal(nextRunEstimate(s, "cache-off", liveCfg.budget), 5);
  assert.equal(decideTick({ ...s, billedMinutes: 346 }, quiet, liveCfg).action, "dispatch"); // 346 + 5 = 351
  assert.equal(decideTick({ ...s, billedMinutes: 347 }, quiet, liveCfg).action, "stop");
});

test("G3 config: the absolute stop date 2026-12-16T00:00:00Z caps the window before first tick + 14 days", () => {
  assert.equal(liveCfg.calendar.stopDate, "2026-12-16T00:00:00Z");
  const first = at("2026-12-04T21:23:00Z");
  assert.equal(calendarEndMs(first, liveCfg), at("2026-12-16T00:00:00Z"));
  const s = { ...base, attempts: [attempt(first)], firstTickMs: first, largestAttemptMinutes: 5, billedMinutes: 20 };
  assert.equal(decideTick(s, { ...quiet, nowMs: at("2026-12-15T23:59:59Z") }, liveCfg).action, "dispatch");
  assert.equal(decideTick(s, { ...quiet, nowMs: at("2026-12-16T00:00:00Z") }, liveCfg).action, "stop");
});
