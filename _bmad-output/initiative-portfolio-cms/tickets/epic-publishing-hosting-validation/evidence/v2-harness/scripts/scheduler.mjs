// The scheduler tick (v2-scheduler.yml) and the raise-only action (v2-ops
// "raise", used by the lost-dispatch scenario and the removal publish).
// State lives on the scratch repository's `state` branch, checked out at
// --state-dir: desired.json { contentVersion, omit, raisedAtMs, attemptId },
// ledger.jsonl (append-only), stop.json (present once stopped).
//
//   node scheduler.mjs tick  --state-dir <dir>
//   node scheduler.mjs raise --state-dir <dir> [--omit <slug,…>]
//
// A tick, in order (Design Notes, Scheduler):
//   stopped already → record a no-op tick and retry the self-disable;
//   0. overlap guard: any v2-sync run queued/in progress, or another tick
//      running → record a skipped tick, exit;
//   1. collect outcomes and billed minutes into the ledger;
//   2. apply lib/guard.mjs;
//   stop → write stop.json and the reason, commit, then `gh workflow disable`;
//   3. raise desired N, commit and push it to `state`;
//   4. take T0;
//   5. dispatch v2-sync with return_run_details (the run id), record it.
// GH_TOKEN is the job's GITHUB_TOKEN (contents: write, actions: write). No
// Cloudflare secret is present in this job.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { decideTick } from "../lib/guard.mjs";
import { appendJsonl, clockOffset, config, readJson, readJsonl, summary, writeJson } from "../lib/common.mjs";
import { collect, ledgerState } from "./collect.mjs";

const cfg = config();
const repo = process.env.GITHUB_REPOSITORY;
const ACTIVE = ["queued", "in_progress", "waiting", "requested", "pending"];

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { "state-dir": { type: "string" }, omit: { type: "string", default: "" } },
});
const [cmd] = positionals;
const dir = values["state-dir"];
if (!dir || !fs.existsSync(path.join(dir, "desired.json"))) throw new Error("--state-dir must be a checkout of the state branch");
const ledger = path.join(dir, "ledger.jsonl");

function run(bin, args, opts = {}) {
  const res = spawnSync(bin, args, { encoding: "utf8", ...opts });
  return { ok: res.status === 0, out: res.stdout ?? "", err: (res.stderr ?? "").trim() };
}
function must(bin, args, opts) {
  const r = run(bin, args, opts);
  if (!r.ok) throw new Error(`${bin} ${args.slice(0, 2).join(" ")} failed: ${r.err.slice(0, 300)}`);
  return r.out;
}

function commitState(message) {
  const git = (args) => must("git", ["-C", dir, ...args]);
  git(["config", "user.name", "github-actions[bot]"]);
  git(["config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com"]);
  git(["add", "-A"]);
  if (run("git", ["-C", dir, "diff", "--cached", "--quiet"]).ok) return git(["rev-parse", "HEAD"]).trim();
  git(["commit", "-q", "-m", message]);
  git(["push", "-q", "origin", `HEAD:${cfg.schedule.stateBranch}`]);
  return git(["rev-parse", "HEAD"]).trim();
}

function countRuns(workflow, statuses, exceptId) {
  let n = 0;
  for (const status of statuses) {
    const ids = must("gh", ["api", `repos/${repo}/actions/workflows/${workflow}/runs?status=${status}&per_page=100`, "--jq", ".workflow_runs[].id"])
      .split("\n")
      .filter(Boolean)
      .filter((id) => id !== String(exceptId));
    n += ids.length;
  }
  return n;
}

function raise(desired, extra) {
  const next = { contentVersion: desired.contentVersion + 1, omit: extra.omit ?? [], raisedAtMs: Date.now(), attemptId: extra.attemptId ?? null };
  writeJson(path.join(dir, "desired.json"), next);
  return next;
}

const tickRunId = Number(process.env.GITHUB_RUN_ID ?? 0);
const event = process.env.GITHUB_EVENT_NAME ?? "local";
const startedMs = Date.now();
const records = readJsonl(ledger);
const desired = readJson(path.join(dir, "desired.json"));

if (cmd === "raise") {
  const omit = values.omit.split(",").map((s) => s.trim()).filter(Boolean);
  const next = raise(desired, { omit });
  appendJsonl(ledger, { type: "raise", version: next.contentVersion, omit, atMs: next.raisedAtMs, runId: tickRunId, event });
  const sha = commitState(`raise desired to cv=${next.contentVersion} without dispatch`);
  console.log(`raise: desired cv=${next.contentVersion}${omit.length ? ` without ${omit.join(",")}` : ""} at ${new Date(next.raisedAtMs).toISOString()}, state ${sha.slice(0, 7)}; nothing dispatched`);
  summary(`- raise: desired cv=${next.contentVersion}${omit.length ? ` (omit ${omit.join(",")})` : ""}, no dispatch`);
} else if (cmd === "tick") {
  const tick = { type: "tick", runId: tickRunId, event, startedMs };
  if (fs.existsSync(path.join(dir, "stop.json"))) {
    const disable = run("gh", ["workflow", "disable", "v2-scheduler.yml", "--repo", repo]);
    appendJsonl(ledger, { ...tick, decision: { action: "noop", reason: "stopped" }, disableRetry: disable.ok ? "ok" : disable.err.slice(0, 200) });
    commitState("tick: no-op (stopped)");
    console.log(`tick: no-op, scheduler stopped (${readJson(path.join(dir, "stop.json")).reason}); disable retry ${disable.ok ? "ok" : "refused"}`);
    process.exit(0);
  }
  // 0. Overlap guard, before anything else.
  const activeSyncRuns = countRuns("v2-sync.yml", ACTIVE);
  const otherTicksRunning = countRuns("v2-scheduler.yml", ["in_progress"], tickRunId);
  if (activeSyncRuns + otherTicksRunning > 0) {
    const decision = decideTick({ ...ledgerState(records), stopped: null }, { nowMs: Date.now(), activeSyncRuns, otherTicksRunning }, cfg);
    appendJsonl(ledger, { ...tick, decision });
    commitState("tick: skipped (overlap)");
    console.log(`tick: skipped, ${decision.reason}; not an attempt`);
    summary(`- tick skipped: ${decision.reason}`);
    process.exit(0);
  }
  // Steps 1–5: any error still leaves a tick record, so the slot is never mistaken for a dropped trigger.
  try {
    // 1. Collect.
    const fresh = collect({ records, repo, downloadDir: path.join(process.env.RUNNER_TEMP ?? "/tmp", "v2-obs") });
    for (const r of fresh) appendJsonl(ledger, r);
    const all = [...records, ...fresh];
    // 2. Guard.
    const state = ledgerState(all);
    if (event === "schedule" && state.firstTickMs === null) state.firstTickMs = startedMs;
    const decision = decideTick(state, { nowMs: Date.now(), activeSyncRuns: 0, otherTicksRunning: 0 }, cfg);
    if (decision.action === "stop") {
      writeJson(path.join(dir, "stop.json"), { reason: decision.reason, atMs: Date.now() });
      appendJsonl(ledger, { ...tick, decision });
      appendJsonl(ledger, { type: "stop", reason: decision.reason, atMs: Date.now(), billedMinutes: state.billedMinutes, attempts: state.attempts.length });
      commitState(`tick: stop (${decision.reason.split(":")[0]})`);
      const disable = run("gh", ["workflow", "disable", "v2-scheduler.yml", "--repo", repo]);
      appendJsonl(ledger, { type: "disable", ok: disable.ok, message: disable.ok ? "disabled" : disable.err.slice(0, 200), atMs: Date.now() });
      commitState("tick: record self-disable result");
      console.log(`tick: STOP, ${decision.reason}; self-disable ${disable.ok ? "ok" : "REFUSED: the Owner disables the workflow"}`);
      summary(`- **scheduler stopped**: ${decision.reason}; self-disable ${disable.ok ? "ok" : "refused"}`);
      process.exit(0);
    }
    if (decision.action !== "dispatch") throw new Error(`unexpected decision ${decision.action}`);
    // 3. Raise N and commit it.
    const dryRun = event !== "schedule";
    const attemptId = `${dryRun ? "dry" : "a"}${String(all.filter((r) => r.type === "attempt" && Boolean(r.dryRun) === dryRun).length + 1).padStart(2, "0")}`;
    const next = raise(desired, { attemptId });
    appendJsonl(ledger, { ...tick, decision, attemptId });
    const stateSha = commitState(`tick ${attemptId}: raise desired to cv=${next.contentVersion}`);
    // The runner clock's NTP offset, read just before T0 (plan, Timing).
    const clock = clockOffset();
    // 4. T0, immediately before the dispatch call.
    const t0Ms = Date.now();
    // 5. Dispatch; return_run_details asks for the run id in the response.
    const inputs = { attempt_id: attemptId, t0_ms: String(t0Ms), state_sha: stateSha, dep_cache: decision.cache, force_fail: "none", observe_mode: "normal", hold_seconds: "0", own_group: "false" };
    const args = ["api", "-X", "POST", `repos/${repo}/actions/workflows/v2-sync.yml/dispatches`, "-f", "ref=main", "-F", "return_run_details=true"];
    for (const [k, v] of Object.entries(inputs)) args.push("-f", `inputs[${k}]=${v}`);
    const res = run("gh", args);
    const dispatchReturnedMs = Date.now();
    let runId = null;
    let runIdSource = null;
    let dispatchResponseKeys = null;
    if (res.ok && res.out.trim()) {
      const body = JSON.parse(res.out);
      dispatchResponseKeys = Object.keys(body);
      runId = body.workflow_run_id ?? null;
      runIdSource = runId ? "return_run_details.workflow_run_id" : null;
    }
    appendJsonl(ledger, {
      type: "attempt",
      attemptId,
      dryRun,
      version: next.contentVersion,
      cache: decision.cache,
      stateSha,
      t0Ms,
      clockOffset: clock,
      dispatchReturnedMs,
      runId,
      runIdSource,
      dispatchResponseKeys,
      dispatchError: res.ok ? null : res.err.slice(0, 200),
      tickRunId,
      budget: decision.budget,
    });
    commitState(`tick ${attemptId}: record dispatch`);
    console.log(`tick ${attemptId}: cv=${next.contentVersion}, cache ${decision.cache}, T0 ${new Date(t0Ms).toISOString()}, dispatch ${res.ok ? "ok" : "FAILED"} in ${dispatchReturnedMs - t0Ms} ms, run ${runId ?? "unknown"}`);
    summary(`- tick ${attemptId}: cv=${next.contentVersion}, cache ${decision.cache}, dispatch ${res.ok ? "ok" : "failed"}; budget ${JSON.stringify(decision.budget)}`);
    if (!res.ok) process.exit(1);
  } catch (error) {
    const message = (error instanceof Error ? error.message : String(error)).slice(0, 200);
    appendJsonl(ledger, { ...tick, decision: { action: "error" }, error: message });
    try {
      commitState("tick: error");
    } catch {
      // best effort: the run's own failure stays visible in Actions
    }
    console.error(`tick: ERROR, ${message}`);
    process.exit(1);
  }
} else {
  throw new Error("commands: tick | raise");
}
