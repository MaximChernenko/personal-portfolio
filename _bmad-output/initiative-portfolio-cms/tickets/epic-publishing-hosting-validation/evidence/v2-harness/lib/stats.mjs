// Reporting statistics fixed by the ticket's Rules: nearest-rank percentiles
// and the distribution-free (order-statistic) 95% interval for the median.
// Values are compared unrounded; formatting is the caller's business.

const ascending = (values) => [...values].sort((a, b) => a - b);

/**
 * Nearest-rank percentile: the value at rank ceil(p/100 * n) (1-based) of the
 * ordered values. p in (0, 100]. Returns null for an empty list.
 * n = 20: p50 is the 10th value, p95 the 19th.
 */
export function nearestRank(values, p) {
  if (!(p > 0 && p <= 100)) throw new RangeError("p must be in (0, 100]");
  if (values.length === 0) return null;
  const sorted = ascending(values);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return { rank, value: sorted[rank - 1] };
}

function binomialCdfHalf(n, k) {
  // P(B <= k) for B ~ Binomial(n, 1/2), exact with BigInt.
  if (k < 0) return 0;
  let term = 1n;
  let sum = 0n;
  for (let i = 0; i <= Math.min(k, n); i += 1) {
    if (i > 0) term = (term * BigInt(n - i + 1)) / BigInt(i);
    sum += term;
  }
  return Number(sum) / 2 ** n;
}

/**
 * Distribution-free confidence interval for the median by order statistics:
 * the ranks (r, n - r + 1) with the largest r such that P(B <= r - 1) <=
 * alpha/2, B ~ Binomial(n, 1/2). Coverage is 1 - 2 P(B <= r - 1) >= 1 - alpha.
 * n = 20, alpha 0.05: the 6th to 15th values (coverage 95.86%).
 * For n < 6 no 95% interval exists: returns { available: false }.
 */
export function medianInterval(values, alpha = 0.05) {
  const n = values.length;
  let r = 0;
  while (r + 1 <= Math.floor((n + 1) / 2) && binomialCdfHalf(n, r) <= alpha / 2) r += 1;
  // r is now the largest rank with P(B <= r - 1) <= alpha / 2 (0 if none).
  if (r < 1) return { available: false, n, reason: `no ${(1 - alpha) * 100}% interval exists for n = ${n}` };
  const sorted = ascending(values);
  const upperRank = n - r + 1;
  return {
    available: true,
    n,
    lowerRank: r,
    upperRank,
    lower: sorted[r - 1],
    upper: sorted[upperRank - 1],
    coverage: 1 - 2 * binomialCdfHalf(n, r - 1),
  };
}

/**
 * Classifies one observation (ticket Approach step 2): success when the
 * version is first seen at or before the deadline (T0 + 15 min); otherwise a
 * failed timeout, keeping a late first sighting (`lateVisibleMs`) for the
 * recovery latency. `seenMs` is null when the version was never seen.
 */
export function observationOutcome({ seenMs, deadlineMs, t0Ms }) {
  if (seenMs !== null && seenMs <= deadlineMs) {
    return { outcome: "success", tVisibleMs: seenMs, lateVisibleMs: null, latencyMs: t0Ms !== null ? seenMs - t0Ms : null };
  }
  return { outcome: "timeout", tVisibleMs: null, lateVisibleMs: seenMs, latencyMs: null };
}

/**
 * Recovery latency of a failed attempt: from its T0 to the first observation
 * of an equal or newer version, from any run (its own late sighting
 * included). `sightings`: [{ version, atMs }]. Null when none is recorded.
 */
export function recoveryLatencyMs(attempt, sightings) {
  const first = sightings
    .filter((s) => s.version >= attempt.version && s.atMs > attempt.t0Ms)
    .reduce((min, s) => (min === null || s.atMs < min ? s.atMs : min), null);
  return first === null ? null : first - attempt.t0Ms;
}

/** The summary the evidence reports for one set of successful latencies (ms). */
export function latencySummary(valuesMs, budgetMs = 60_000) {
  const p50 = nearestRank(valuesMs, 50);
  const p95 = nearestRank(valuesMs, 95);
  return {
    n: valuesMs.length,
    min: valuesMs.length ? Math.min(...valuesMs) : null,
    max: valuesMs.length ? Math.max(...valuesMs) : null,
    p50,
    p95,
    medianInterval: medianInterval(valuesMs),
    // Unrounded comparison with the 60.0 s budget (ticket AC 1).
    p50WithinBudget: p50 ? p50.value <= budgetMs : null,
    p95WithinBudget: p95 ? p95.value <= budgetMs : null,
  };
}
