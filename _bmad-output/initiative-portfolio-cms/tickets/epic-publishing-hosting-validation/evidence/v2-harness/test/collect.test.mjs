import assert from "node:assert/strict";
import { test } from "node:test";
import { jobMinutes, overlappingRuns, runMinutes } from "../scripts/collect.mjs";

const run = (id, created, updated) => ({ id, created_at: created, updated_at: updated });

test("distorted: another v2-sync run overlapping the attempt's run is flagged, never dropped", () => {
  const mine = run(1, "2026-12-10T12:23:05Z", "2026-12-10T12:31:00Z");
  const runs = [
    mine,
    run(2, "2026-12-10T12:30:00Z", "2026-12-10T12:38:00Z"), // starts before mine ends
    run(3, "2026-12-10T12:00:00Z", "2026-12-10T12:23:05Z"), // ends exactly as mine starts
    run(4, "2026-12-10T12:31:00Z", "2026-12-10T12:40:00Z"), // starts exactly as mine ends
  ];
  assert.deepEqual(overlappingRuns(mine, runs), [2]);
  assert.deepEqual(overlappingRuns(mine, [mine]), []);
});

test("billing: each job rounded up to a whole minute; skipped or unstarted jobs bill nothing", () => {
  assert.equal(jobMinutes({ conclusion: "success", started_at: "2026-12-10T12:00:00Z", completed_at: "2026-12-10T12:00:01Z" }), 1);
  assert.equal(jobMinutes({ conclusion: "success", started_at: "2026-12-10T12:00:00Z", completed_at: "2026-12-10T12:02:00Z" }), 2);
  assert.equal(jobMinutes({ conclusion: "failure", started_at: "2026-12-10T12:00:00Z", completed_at: "2026-12-10T12:02:01Z" }), 3);
  assert.equal(jobMinutes({ conclusion: "skipped", started_at: null, completed_at: null }), 0);
});

test("billing: a re-run's carried-over jobs are counted once (G2 observation)", () => {
  const job = (name, attempt, start, end) => ({ name, run_attempt: attempt, conclusion: "success", started_at: start, completed_at: end });
  const jobs = [
    job("decide", 1, "2026-12-04T19:52:00Z", "2026-12-04T19:52:13Z"),
    job("build", 1, "2026-12-04T19:52:16Z", "2026-12-04T19:53:11Z"),
    job("deploy", 1, "2026-12-04T19:53:14Z", "2026-12-04T19:54:05Z"),
    job("decide", 2, "2026-12-04T19:52:00Z", "2026-12-04T19:52:13Z"), // carried over, not re-executed
    job("build", 2, "2026-12-04T19:52:16Z", "2026-12-04T19:53:11Z"), // carried over
    job("deploy", 2, "2026-12-04T20:02:05Z", "2026-12-04T20:02:35Z"), // re-executed
  ];
  assert.equal(runMinutes(jobs), 4);
});
