import assert from "node:assert/strict";
import { test } from "node:test";
import { latencySummary, medianInterval, nearestRank, observationOutcome, recoveryLatencyMs } from "../lib/stats.mjs";

const oneTo = (n) => Array.from({ length: n }, (_, i) => i + 1);
const shuffled = (values) => [...values].reverse();

test("nearest rank: n = 20 gives p50 = 10th and p95 = 19th", () => {
  const values = shuffled(oneTo(20).map((i) => i * 1000));
  assert.deepEqual(nearestRank(values, 50), { rank: 10, value: 10_000 });
  assert.deepEqual(nearestRank(values, 95), { rank: 19, value: 19_000 });
});

test("nearest rank: small and odd n", () => {
  assert.equal(nearestRank([], 50), null);
  assert.deepEqual(nearestRank([7], 50), { rank: 1, value: 7 });
  assert.deepEqual(nearestRank([7], 95), { rank: 1, value: 7 });
  assert.deepEqual(nearestRank([3, 1, 2], 50), { rank: 2, value: 2 });
  assert.deepEqual(nearestRank(oneTo(21), 95), { rank: 20, value: 20 });
  assert.deepEqual(nearestRank(oneTo(25), 95), { rank: 24, value: 24 });
  assert.throws(() => nearestRank([1], 0), RangeError);
});

test("median interval: n = 20 is the 6th to 15th values", () => {
  const ci = medianInterval(shuffled(oneTo(20)));
  assert.equal(ci.available, true);
  assert.equal(ci.lowerRank, 6);
  assert.equal(ci.upperRank, 15);
  assert.equal(ci.lower, 6);
  assert.equal(ci.upper, 15);
  assert.ok(ci.coverage >= 0.95 && ci.coverage < 0.96);
});

test("median interval: known ranks for other n", () => {
  // Classic order-statistic table (alpha 0.05, two-sided).
  const expected = { 6: [1, 6], 7: [1, 7], 8: [1, 8], 9: [2, 8], 10: [2, 9], 15: [4, 12], 25: [8, 18], 30: [10, 21], 35: [12, 24] };
  for (const [n, [lo, hi]] of Object.entries(expected)) {
    const ci = medianInterval(oneTo(Number(n)));
    assert.equal(ci.available, true, `n = ${n}`);
    assert.deepEqual([ci.lowerRank, ci.upperRank], [lo, hi], `n = ${n}`);
    assert.ok(ci.coverage >= 0.95, `coverage n = ${n}`);
  }
});

test("median interval: not available below n = 6", () => {
  for (const n of [0, 1, 2, 5]) assert.equal(medianInterval(oneTo(n)).available, false, `n = ${n}`);
});

test("latency summary compares p50 and p95 with 60.0 s unrounded", () => {
  const values = oneTo(20).map((i) => 50_000 + i * 500); // 50.5 s … 60.0 s
  const s = latencySummary(values);
  assert.equal(s.p50.value, 55_000);
  assert.equal(s.p95.value, 59_500);
  assert.equal(s.p95WithinBudget, true);
  const over = latencySummary(values.map((v) => v + 501)); // p95 = 60.001 s
  assert.equal(over.p95.value, 60_001);
  assert.equal(over.p95WithinBudget, false);
  assert.equal(latencySummary([]).p50, null);
});

test("observation: success at or before T0 + 15 min; later is a failed timeout that keeps the late sighting", () => {
  const t0Ms = 1_000_000;
  const deadlineMs = t0Ms + 15 * 60_000;
  assert.deepEqual(observationOutcome({ seenMs: deadlineMs, deadlineMs, t0Ms }), { outcome: "success", tVisibleMs: deadlineMs, lateVisibleMs: null, latencyMs: 900_000 });
  assert.deepEqual(observationOutcome({ seenMs: deadlineMs + 1, deadlineMs, t0Ms }), { outcome: "timeout", tVisibleMs: null, lateVisibleMs: deadlineMs + 1, latencyMs: null });
  assert.deepEqual(observationOutcome({ seenMs: null, deadlineMs, t0Ms }), { outcome: "timeout", tVisibleMs: null, lateVisibleMs: null, latencyMs: null });
});

test("recovery latency: T0 to the first sighting of an equal or newer version, own late sighting included", () => {
  const failed = { version: 7, t0Ms: 1_000 };
  // Its own late sighting comes first.
  assert.equal(recoveryLatencyMs(failed, [{ version: 7, atMs: 961_000 }, { version: 8, atMs: 10_801_000 }]), 960_000);
  // Never seen itself: the next attempt's newer version recovers it.
  assert.equal(recoveryLatencyMs(failed, [{ version: 6, atMs: 500_000 }, { version: 8, atMs: 10_801_000 }]), 10_800_000);
  // Older versions and sightings before T0 do not count.
  assert.equal(recoveryLatencyMs(failed, [{ version: 6, atMs: 2_000 }, { version: 9, atMs: 500 }]), null);
});
