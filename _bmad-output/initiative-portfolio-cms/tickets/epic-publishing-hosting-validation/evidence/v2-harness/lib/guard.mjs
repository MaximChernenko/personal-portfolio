// The scheduler's decision rules (pure functions, unit-tested): the calendar
// rule of ticket Approach step 2, the overlap guard, the stop conditions of
// step 3 (completion, attempt cap, calendar cap, budget with the scenario
// reserve) and the G2 budget projection. Nothing here raises a cap: every
// limit comes from config.json and is only ever compared against.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** UTC calendar date (YYYY-MM-DD) of a ms timestamp. */
const utcDate = (ms) => new Date(ms).toISOString().slice(0, 10);

/**
 * The calendar rule over the successful cache-on runs (their T0, ms):
 * at least `successfulRuns` runs, at least `minSpacingMinutes` apart, at most
 * `maxRunsPerUtcDay` per UTC day, none on the hour, over at least
 * `minDistinctUtcDates` UTC dates, and in at least `minWindows` six-hour UTC
 * windows holding at least `minRunsPerWindow` runs each.
 */
export function calendarRule(t0s, rule) {
  const sorted = [...t0s].sort((a, b) => a - b);
  const windows = {};
  const perDay = {};
  for (const t of sorted) {
    const w = Math.floor(new Date(t).getUTCHours() / rule.windowHours);
    windows[w] = (windows[w] ?? 0) + 1;
    perDay[utcDate(t)] = (perDay[utcDate(t)] ?? 0) + 1;
  }
  let minGapMinutes = null;
  for (let i = 1; i < sorted.length; i += 1) {
    const gap = (sorted[i] - sorted[i - 1]) / 60_000;
    minGapMinutes = minGapMinutes === null ? gap : Math.min(minGapMinutes, gap);
  }
  const qualifyingWindows = Object.values(windows).filter((n) => n >= rule.minRunsPerWindow).length;
  const checks = {
    count: sorted.length >= rule.successfulRuns,
    spacing: minGapMinutes === null || minGapMinutes >= rule.minSpacingMinutes,
    perDay: Object.values(perDay).every((n) => n <= rule.maxRunsPerUtcDay),
    notOnTheHour: sorted.every((t) => new Date(t).getUTCMinutes() !== 0),
    dates: Object.keys(perDay).length >= rule.minDistinctUtcDates,
    windows: qualifyingWindows >= rule.minWindows,
  };
  return {
    met: Object.values(checks).every(Boolean),
    checks,
    runs: sorted.length,
    distinctDates: Object.keys(perDay).length,
    windows,
    qualifyingWindows,
    minGapMinutes,
  };
}

/**
 * Overlap guard (Design Notes, Scheduler step 0): a tick neither raises nor
 * dispatches while any v2-sync run is queued or in progress, or another tick
 * is running. The skipped tick is recorded, never counted as an attempt.
 */
export function overlapGuard({ activeSyncRuns, otherTicksRunning = 0 }) {
  if (activeSyncRuns > 0) return { skip: true, reason: `overlap: ${activeSyncRuns} v2-sync run(s) queued or in progress` };
  if (otherTicksRunning > 0) return { skip: true, reason: `overlap: ${otherTicksRunning} other tick(s) running` };
  return { skip: false };
}

/** The reserve kept for the mandatory scenarios and cleanup (minutes). */
export function reserveMinutes(budget) {
  return budget.reserve.measuredMinutes ?? budget.reserve.planningMinutes;
}

/** The planning reserve from its itemized costs plus the margin, rounded up. */
export function itemizedReserve(reserve) {
  const sum = Object.values(reserve.items).reduce((a, b) => a + b, 0);
  return Math.ceil(sum * (1 + reserve.marginPercent / 100) - 1e-9);
}

/** Which phase the window is in, from the attempts so far. */
export function phase(attempts, cfg) {
  const successes = attempts.filter((a) => a.cache === "on" && a.outcome === "success").map((a) => a.t0Ms);
  const rule = calendarRule(successes, cfg.calendarRule);
  const cacheOffAttempts = attempts.filter((a) => a.cache === "off").length;
  if (!rule.met) return { name: "cache-on", rule, cacheOffAttempts };
  if (cacheOffAttempts < cfg.cacheOffRuns) return { name: "cache-off", rule, cacheOffAttempts };
  return { name: "complete", rule, cacheOffAttempts };
}

/**
 * The next-run estimate (minutes): the largest attempt so far (tick plus its
 * v2-sync run), or the planning value before any; in the cache-off phase, the
 * larger of that and the measured cache-off dry run.
 */
export function nextRunEstimate(state, phaseName, budget) {
  let estimate = state.largestAttemptMinutes ?? budget.measuredPerAttemptCacheOn ?? budget.planningPerAttemptMinutes;
  if (phaseName === "cache-off") {
    const off = state.cacheOffDryRunMinutes ?? budget.measuredPerAttemptCacheOff;
    if (off != null) estimate = Math.max(estimate, off);
  }
  return estimate;
}

/**
 * The tick decision. `state`: { attempts: [{ attemptId, cache, t0Ms, outcome }],
 * billedMinutes (cumulative, every scratch-repository job, each rounded up),
 * largestAttemptMinutes, cacheOffDryRunMinutes, firstTickMs, stopped }.
 * `ctx`: { nowMs, activeSyncRuns, otherTicksRunning }.
 * Returns { action: "noop" | "skip" | "stop" | "dispatch", reason, … }.
 */
export function decideTick(state, ctx, cfg) {
  if (state.stopped) return { action: "noop", reason: `already stopped: ${state.stopped.reason}` };
  const overlap = overlapGuard(ctx);
  if (overlap.skip) return { action: "skip", reason: overlap.reason };

  const current = phase(state.attempts, cfg);
  if (current.name === "complete") {
    return { action: "stop", reason: "complete: calendar rule met and cache-off runs done", phase: current.name };
  }
  if (state.attempts.length >= cfg.caps.attempts) {
    return { action: "stop", reason: `attempt cap: ${state.attempts.length} of ${cfg.caps.attempts}`, phase: current.name };
  }
  const calendarEnd = calendarEndMs(state.firstTickMs, cfg);
  if (calendarEnd !== null && ctx.nowMs >= calendarEnd) {
    return { action: "stop", reason: `calendar cap reached at ${new Date(calendarEnd).toISOString()}`, phase: current.name };
  }
  const ceiling = cfg.caps.billedMinutes - reserveMinutes(cfg.budget);
  const estimate = nextRunEstimate(state, current.name, cfg.budget);
  if (state.billedMinutes + estimate > ceiling) {
    return {
      action: "stop",
      reason: `budget: ${state.billedMinutes} billed + ${estimate} next-run estimate > ${ceiling} latency ceiling (450 - reserve)`,
      phase: current.name,
    };
  }
  return {
    action: "dispatch",
    cache: current.name === "cache-off" ? "off" : "on",
    phase: current.name,
    budget: { billed: state.billedMinutes, estimate, ceiling },
  };
}

/** The calendar cap: the earlier of first tick + caps.calendarDays and config's stopDate. */
export function calendarEndMs(firstTickMs, cfg) {
  const bounds = [];
  if (firstTickMs != null) bounds.push(firstTickMs + cfg.caps.calendarDays * DAY);
  if (cfg.calendar?.stopDate) bounds.push(Date.parse(cfg.calendar.stopDate));
  return bounds.length ? Math.min(...bounds) : null;
}

/**
 * G2 projection: cumulative minutes so far + (successful runs + failed
 * allowance) cache-on attempts + cache-off attempts + reserve <= the cap.
 * If it does not fit, the Owner gets the options at G3; nothing is raised.
 */
export function projection({ cumulativeMinutes, perAttemptOn, perAttemptOff, reserve }, cfg) {
  const onAttempts = cfg.calendarRule.successfulRuns + cfg.budget.failedAttemptAllowance;
  const total = cumulativeMinutes + onAttempts * perAttemptOn + cfg.cacheOffRuns * perAttemptOff + reserve;
  const attempts = onAttempts + cfg.cacheOffRuns;
  return {
    total,
    cap: cfg.caps.billedMinutes,
    fits: total <= cfg.caps.billedMinutes && attempts <= cfg.caps.attempts,
    attempts,
    headroom: cfg.caps.billedMinutes - total,
  };
}

/** Scenario gate during the attended session (Design Notes, Budget). */
export function scenarioAllowed({ cumulativeMinutes, scenarioCost, pendingCosts, cleanupCost }, cfg) {
  const limit = cfg.caps.billedMinutes - pendingCosts - cleanupCost;
  return { allowed: cumulativeMinutes + scenarioCost <= limit, limit };
}
