// Collects, for the scheduler tick and for the final evidence:
// - the outcome of every attempt whose v2-sync run has completed, from its
//   observation artifact (success / failed with cause), its job and step
//   times from the jobs API (1 s resolution), and a `distorted` flag when
//   another v2-sync run overlapped it;
// - billed minutes for every run in the scratch repository (every workflow,
//   every job, each rounded up to a whole minute, from the jobs API; the
//   `timing` endpoint is closing down), refreshed when a run is re-run.
// Writes only new ledger records; never rewrites or drops one.
//
//   node collect.mjs --state-dir <state branch checkout or .state> [--repo <owner/name>] [--download-dir <dir>]
//        (append to ledger.jsonl; --repo defaults to GITHUB_REPOSITORY)
//   node collect.mjs --ledger <ledger.jsonl> --print-state                        (guard state, for inspection)
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { appendJsonl, isMain, readJson, readJsonl } from "../lib/common.mjs";

const ms = (iso) => (iso ? Date.parse(iso) : null);

/** Billed minutes of one job: whole minutes, rounded up; a skipped or never-started job bills nothing. */
export function jobMinutes(job) {
  if (job.conclusion === "skipped" || !job.started_at || !job.completed_at) return 0;
  return Math.max(1, Math.ceil((ms(job.completed_at) - ms(job.started_at)) / 60_000));
}

/** Other v2-sync runs whose lifetime overlapped this run's: the attempt is flagged distorted, never dropped. */
export function overlappingRuns(run, syncRuns) {
  const created = ms(run.created_at);
  const ended = ms(run.updated_at);
  return syncRuns.filter((r) => r.id !== run.id && ms(r.created_at) < ended && ms(r.updated_at) > created).map((r) => r.id);
}

/**
 * Billed minutes of one run across its attempts. A re-run attempt lists the
 * jobs it did not re-execute again, with their original timestamps (observed
 * at G2, 2026-12-04): count each executed job once, by name and start/end.
 */
export function runMinutes(jobs) {
  const seen = new Set();
  let sum = 0;
  for (const j of jobs) {
    const key = `${j.name}|${j.started_at}|${j.completed_at}`;
    if (seen.has(key)) continue;
    seen.add(key);
    sum += jobMinutes(j);
  }
  return sum;
}

/** The latest record of each kind per key. */
function latestBy(records, type, key) {
  const map = new Map();
  for (const r of records) if (r.type === type) map.set(r[key], r);
  return map;
}

/**
 * Guard state from the ledger (lib/guard.mjs decideTick). Attempts from a
 * manual (dry-run) tick are not latency attempts; their minutes still count.
 */
export function ledgerState(records) {
  const billing = latestBy(records, "billing", "runId");
  const outcomes = latestBy(records, "outcome", "attemptId");
  const attempts = records
    .filter((r) => r.type === "attempt" && !r.dryRun)
    .map((a) => ({
      attemptId: a.attemptId,
      cache: a.cache,
      t0Ms: a.t0Ms,
      runId: a.runId,
      tickRunId: a.tickRunId,
      outcome: outcomes.get(a.attemptId)?.outcome ?? (a.runId ? "pending" : "failed"),
    }));
  const minutesOf = (runId) => billing.get(runId)?.minutes ?? 0;
  const attemptCosts = attempts.filter((a) => a.runId && billing.has(a.runId)).map((a) => minutesOf(a.runId) + minutesOf(a.tickRunId));
  const scheduledTicks = records.filter((r) => r.type === "tick" && r.event === "schedule");
  const stop = records.findLast((r) => r.type === "stop");
  return {
    attempts,
    billedMinutes: [...billing.values()].reduce((sum, b) => sum + b.minutes, 0),
    largestAttemptMinutes: attemptCosts.length ? Math.max(...attemptCosts) : null,
    cacheOffDryRunMinutes: null, // config.budget.measuredPerAttemptCacheOff holds the measured G2 value
    firstTickMs: scheduledTicks.length ? scheduledTicks[0].startedMs : null,
    stopped: stop ? { reason: stop.reason } : null,
  };
}

function gh(args, { allowFail = false } = {}) {
  const res = spawnSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (res.status !== 0) {
    if (allowFail) return null;
    throw new Error(`gh ${args.slice(0, 2).join(" ")} failed: ${res.stderr.trim().slice(0, 300)}`);
  }
  return res.stdout;
}
const jsonLines = (text) => (text ?? "").split("\n").filter(Boolean).map((l) => JSON.parse(l));

export function listRuns(repo) {
  return jsonLines(
    gh(["api", "--paginate", `repos/${repo}/actions/runs?per_page=100`, "--jq",
      ".workflow_runs[] | {id, path, event, status, conclusion, created_at, updated_at, run_started_at, run_attempt}"]),
  );
}

export function listJobs(repo, runId) {
  return jsonLines(
    gh(["api", "--paginate", `repos/${repo}/actions/runs/${runId}/jobs?filter=all&per_page=100`, "--jq",
      ".jobs[] | {name, run_attempt, status, conclusion, started_at, completed_at, steps: [.steps[]? | {name, conclusion, started_at, completed_at}]}"]),
  );
}

/**
 * One run's observation artifact (first run attempt that has one):
 * { observation } when downloaded, { observation: null } when the run has no
 * observation-* artifact, or { retry: true } when listing or downloading
 * failed (the attempt stays pending; a later collect retries).
 */
function downloadObservation(repo, runId, dir) {
  const listed = gh(["api", "--paginate", `repos/${repo}/actions/runs/${runId}/artifacts?per_page=100`, "--jq", ".artifacts[].name"], { allowFail: true });
  if (listed === null) return { retry: true };
  if (!listed.split("\n").some((n) => n.startsWith("observation-"))) return { observation: null };
  const target = path.join(dir, String(runId));
  fs.rmSync(target, { recursive: true, force: true });
  if (gh(["run", "download", String(runId), "--repo", repo, "--pattern", "observation-*", "-D", target], { allowFail: true }) === null) return { retry: true };
  const found = fs.existsSync(target)
    ? fs.readdirSync(target).sort().map((d) => path.join(target, d, "observation.json")).find((f) => fs.existsSync(f))
    : undefined;
  return found ? { observation: readJson(found) } : { retry: true };
}

const timeline = (jobs) =>
  jobs.map((j) => ({
    job: j.name,
    runAttempt: j.run_attempt,
    conclusion: j.conclusion,
    startedMs: ms(j.started_at),
    completedMs: ms(j.completed_at),
    steps: (j.steps ?? []).map((s) => [s.name, ms(s.started_at), ms(s.completed_at), s.conclusion]),
  }));

/** New ledger records: billing for new or re-run runs, outcomes for completed attempts. */
export function collect({ records, repo, downloadDir, now = Date.now() }) {
  const out = [];
  const runs = listRuns(repo);
  const billing = latestBy(records, "billing", "runId");
  const jobsCache = new Map();
  const jobsOf = (id) => {
    if (!jobsCache.has(id)) jobsCache.set(id, listJobs(repo, id));
    return jobsCache.get(id);
  };
  for (const run of runs.filter((r) => r.status === "completed")) {
    const known = billing.get(run.id);
    if (known && known.updatedAt === run.updated_at) continue;
    const jobs = jobsOf(run.id);
    out.push({
      type: "billing",
      runId: run.id,
      workflow: path.basename(run.path ?? ""),
      event: run.event,
      runAttempt: run.run_attempt,
      createdMs: ms(run.created_at),
      updatedAt: run.updated_at,
      minutes: runMinutes(jobs),
      jobs: jobs.map((j) => ({ name: j.name, runAttempt: j.run_attempt, minutes: jobMinutes(j) })),
      collectedMs: now,
    });
  }
  const outcomes = latestBy(records, "outcome", "attemptId");
  const syncRuns = runs.filter((r) => (r.path ?? "").endsWith("/v2-sync.yml"));
  for (const a of records.filter((r) => r.type === "attempt" && !outcomes.has(r.attemptId))) {
    if (!a.runId) {
      out.push({ type: "outcome", attemptId: a.attemptId, outcome: "failed", cause: `dispatch failed: ${a.dispatchError ?? "no run id"}`, collectedMs: now });
      continue;
    }
    const run = runs.find((r) => r.id === a.runId);
    if (!run || run.status !== "completed") continue; // still pending: collected by a later tick
    const download = downloadObservation(repo, run.id, downloadDir);
    if (download.retry) continue; // transient listing or download error: stays pending, retried next collect
    const obs = download.observation;
    const jobs = jobsOf(run.id);
    const created = ms(run.created_at);
    const overlapping = overlappingRuns(run, syncRuns);
    const failedStep = jobs.flatMap((j) => (j.steps ?? []).filter((s) => s.conclusion === "failure").map((s) => `${j.name}: ${s.name}`))[0];
    out.push({
      type: "outcome",
      attemptId: a.attemptId,
      runId: run.id,
      conclusion: run.conclusion,
      outcome: obs?.outcome === "success" ? "success" : "failed",
      cause: obs?.outcome === "success" ? null : obs ? `observation: ${obs.outcome}` : `no observation; run ${run.conclusion}${failedStep ? ` at ${failedStep}` : ""}`,
      distorted: overlapping.length > 0,
      overlappingRuns: overlapping,
      runCreatedMs: created,
      runStartedMs: ms(run.run_started_at),
      timeline: timeline(jobs),
      observation: obs,
      collectedMs: now,
    });
  }
  return out;
}

function main() {
  const { values } = parseArgs({
    options: {
      "state-dir": { type: "string" },
      "download-dir": { type: "string" },
      ledger: { type: "string" },
      repo: { type: "string", default: process.env.GITHUB_REPOSITORY },
      "print-state": { type: "boolean", default: false },
    },
  });
  if (values["print-state"]) {
    console.log(JSON.stringify(ledgerState(readJsonl(values.ledger)), null, 2));
    return;
  }
  const ledger = path.join(values["state-dir"], "ledger.jsonl");
  const records = readJsonl(ledger);
  if (!values.repo) throw new Error("--repo <owner/name> or GITHUB_REPOSITORY is required");
  const fresh = collect({ records, repo: values.repo, downloadDir: values["download-dir"] ?? path.join(process.env.RUNNER_TEMP ?? "/tmp", "v2-obs") });
  for (const r of fresh) appendJsonl(ledger, r);
  console.log(`collect: ${fresh.length} new record(s); ${JSON.stringify(ledgerState([...records, ...fresh]).billedMinutes)} billed minutes so far`);
}

if (isMain(import.meta.url)) main();
