# V2 evidence: Publish→visible, ordering, failure and removal on the selected host

Ticket 2 (V2). Plan: `../tickets/spike-v2-how-long-does-publish-visible-take-and-do-ordering-failu-plan.md`. Harness: `v2-harness/`.

**Status: closed early with reduced scope (Owner Decision 2026-12-09).** The latency window ran from 2026-12-04 to 2026-12-09: 11 attempts, all successful. p50 is 136.4 s and p95 is 158.4 s, both over 60.0 s. The ordering, failure and removal scenarios were not run. Every temporary resource is deleted. The G1–G3 sections below are the record as written at the time. The results, the acceptance criteria and the Owner verdict start at "Owner Decision 2026-12-09".

Redaction (AD-22): no account names, identifiers, hostnames, amounts of money or payment details are recorded here. Placeholders: `<scratch-repo>`, `<project>`, `<site>`.

## G1: Owner authorization and cost position (2026-12-04)

The Owner authorized Phase B provisioning within the approved plan's scope on 2026-12-04. Each later external action keeps its own checkpoint: the push of the snapshot, the dry runs (G2), arming the schedule (G3) and the attended session (G4).

The Owner checked the billing dashboards in person on 2026-12-04 and confirmed:

**GitHub (the account that will own `<scratch-repo>`):**
- Plan: GitHub Free.
- Remaining included Actions allowance: about 1,900 standard Linux runner minutes. That is more than the spike's 450 billed-minute cap, so the cap binds first.
- Account-level Actions budget: $0, with paid usage beyond the included allowance blocked.
- Alerts for included usage: on.

**Cloudflare:**
- Workers (and Pages) on the Free plan; Workers and Durable Objects on the Free tier.
- Zero Trust Free was already active, so the Access step in the removal run needs no new subscription.
- No paid subscriptions or add-ons are visible.
- A billing method exists on the account (details not recorded). The $0 position therefore depends on not enabling any paid feature. None is authorized: no upgrades, paid features or extra charges.

**Cost position for the spike:** $0 Actions (bounded by the 450-minute cap inside the included allowance and the $0 budget) and $0 Cloudflare (Free plans only). Product-repository CI is tracked separately, per the plan's Owner decisions.

**Safeguard added before the first push:** `v2-scheduler` runs on its schedule only when the repository variable `V2_SCHEDULE_ARMED` is `true`, which is set at G3. Before that, scheduled runs are skipped. A skipped run bills 0 minutes and does not start the calendar cap.

## Provisioning log (Phase B)

| Date (UTC) | Step | Done by | Result |
|---|---|---|---|
| 2026-12-04 | G1 authorization and cost position | Owner | Confirmed (above) |
| 2026-12-04 | Scheduler arming guard added; snapshot of 044d575 + harness built locally and verified (harness tests 34 pass, 1 skipped by design; actionlint clean; redaction check and gitleaks clean). Not pushed | Claude | Ready for the push checkpoint |
| 2026-12-04 | `<scratch-repo>` created: private, empty; Actions limited to GitHub-owned actions with SHA pinning required; default workflow permissions read; PR approval off; no secrets, variables or rulesets (rulesets unavailable on Free private) | Owner; verified by Claude (read-only API) | Matches the plan |
| 2026-12-04 18:59 UTC | Snapshot pushed to `<scratch-repo>`: `main` 6286e24e9a6ce22f995a3153a765f7f5a9568071 (tree 8eed0ced), `state` c6095aab64bed64cbbfcc7c7ef86befde328b5a9 (tree 306fdb87). Commits rebuilt before the push with the Owner's GitHub noreply identity, set in the scratch repository's local config only; trees unchanged; exactly 2 parentless commits; redaction check, gitleaks history and directory scans clean. After the push: both remote SHAs match, default branch `main`, 0 workflow runs (nothing billed), 3 workflows active, 0 variables (scheduler unarmed), 0 secrets | Push by Claude (Owner-approved); verified by Claude | Done |
| 2026-12-04 19:06 UTC | Pages project `<project>` created in the dashboard (classic Pages, Direct Upload, no Git source), hostname exactly `<site>` (project name, no suffix), production branch `main`, 0 deployments (nothing uploaded on the "Deploy site" screen), "Restrict previews" on ("Manage" shown; Cloudflare created its Access application), no other features or paid services | Owner (dashboard); API confirmation pending the observe token (G2 `check-readonly` / `list`) | Matches the plan |
| 2026-12-04 19:41–19:46 UTC | Two Cloudflare user API tokens (custom), each with one permission and scoped to the Owner's one account, start 2026-12-04, end 2026-12-20 (creation + 16 days), no IP filtering: `v2-deploy` = Account · Cloudflare Pages · Edit; `v2-observe` = Account · Cloudflare Pages · Read (the dashboard offers no separate Pages Metadata Read, so the plan's fallback applies). Values never left the Owner's hands | Owner | Matches the plan (observe token: documented fallback) |
| 2026-12-04 19:41–19:46 UTC | Four repository secrets added: `CF_ACCOUNT_ID`, `CF_DEPLOY_TOKEN`, `CF_OBSERVE_TOKEN`, `CF_PAGES_PROJECT` | Owner; names verified by Claude via the API at 19:48 UTC (values are never returned) | Done |
| 2026-12-04 19:48 UTC | State before G2: 0 workflow runs (0 billed minutes), 0 repository variables (scheduler unarmed), 3 v2 workflows active, branches unchanged | Claude (read-only API) | Phase B provisioning complete; waiting for G2 |

## G2: dry runs (2026-12-04 19:50–20:03 UTC)

Owner-approved, cap 40 billed minutes. Six steps ran one at a time, each only after the previous one's result was read. No stop criterion fired and nothing was retried. Billed minutes come from the jobs API, each job rounded up to a whole minute, and each executed job counted once.

### Consumption per job

| Step | Jobs: duration / billed min | Billed |
|---|---|---|
| 1. `v2-ops check-readonly` | check-readonly 20 s / 1 (queue 4 s) | 1 |
| 2. `v2-sync` dry run 1 (cache on, empty), desired cv=0 | decide 13 s / 1; build 55 s / 1; deploy 51 s / 1 (run wall time 2 min 12 s) | 3 |
| 3. `v2-ops list` | list 15 s / 1 | 1 |
| 4. Manual tick (dry run attempt, not a latency attempt) | tick 23 s / 1 (tick step 7 s; dispatch call 1.49 s) | 1 |
| 4. → `v2-sync` dry run 2 (cache warm), cv=1 | decide 20 s / 1; build 63 s / 2; deploy 42 s / 1 (wall 2 min 16 s) | 4 |
| 5. `v2-ops raise` (cv=2, no dispatch) | raise 17 s / 1 | 1 |
| 5. `v2-sync` dry run 3 (cache off), cv=2 | decide 15 s / 1; build 60 s / 1; deploy 45 s / 1 (wall 2 min 11 s) | 3 |
| 6. Re-run of dry run 1's deploy job only | deploy (attempt 2) 30 s / 1 | 1 |
| **Total** | | **15 of 40** |

**Overhead per job:**
- Queue: 2–4 s.
- `needs` gap between jobs: about 3 s.
- Set up job: 0–3 s; checkout: 1–6 s; `setup-node`: 5–8 s.

**Build steps:**
- `pnpm install`: 4–6 s with or without the dependency cache; restoring the cache took 6 s.
- Chromium install: 15–19 s.
- `next build`: 8–12 s.
- Gates: schema 76–91 ms, a11y 2.6–3.3 s, links 30–40 ms, scan 35–41 ms.

**Deploy steps:**
- wrangler install: 9–16 s.
- Check, upload and promotion: 9–12 s, of which upload and promotion took 6.3–10.1 s.
- Observation: under 1 s (first poll).

**Cache effect:** the dependency cache makes no measurable difference at this size.

### First end-to-end reading (dry run 2; one run, not a measurement)

- **T0 → visible: 132.4 s.** Production showed the version on the first poll.
- T0 → end of the pre-promotion check: 124.4 s.
- Check → promotion: 7.0 s, the AD-10 residual window, of which upload and promotion took 6.3 s.
- Promotion → visible: 1.0 s.
- `version.json` and the changed page were seen within 0.17 s of each other.
- Most of the time goes to the three jobs: one run of Decide, Build and Deploy, with their setup and the gaps between them.

Headers when visible, for `version.json` and HTML: `cache-control: public, max-age=0, must-revalidate`. Runner image 20261129.29.1 on every job. `chronyc` is available on runners; offsets were 0 to 6.5e-8 s on the tick, deploy and observe runners.

### Empirical checks

| Check | Result |
|---|---|
| Read-only token refused on a write | **VERIFIED**: 403, "10000: Authentication error" |
| Observe token (Pages Read) reads the project, the deployments and `canonical_deployment` metadata | **VERIFIED** (empty, then `cv=0`) |
| A production-branch deploy promotes immediately | **VERIFIED**, 3 of 3: canonical equals the new version right after wrangler |
| wrangler 4.171.0 deploys classic Pages without delegating to Workers | **VERIFIED** |
| Production hostname is exactly `<project>.pages.dev` | **VERIFIED** (observation succeeded) |
| Dispatch returns the run id | **VERIFIED**: `return_run_details` returns `workflow_run_id`, `run_url`, `html_url`; the ledger records `runIdSource: return_run_details.workflow_run_id` |
| A job re-run reuses the old inputs and artifact | **VERIFIED**: the deploy re-run used cv=0 and the original site artifact. The pre-promotion check refused (production 2 > ours 0, ancestry false); nothing was promoted |
| Re-run billing | **FINDING**: a re-run attempt lists the jobs it did not re-execute again, with their original timestamps. `collect.mjs` would have double-counted them. Fixed locally (`runMinutes`, tested); not yet pushed |
| Deployment-list pagination | **NOT EXERCISED** (one page). It is exercised when the list grows during the window; `delete-superseded` confirms each deletion with a GET |
| The workflow can disable itself | **NOT RUN**: checked at the first real stop, with the documented no-op fallback |
| Access on per-deployment URLs | **NOT RUN**: at G4 (removal) |
| Scheduled runs skipped before arming | **PENDING**: first cron slot 21:23 UTC |
| Identifiers in run logs | **None**: no project name, unmasked `pages.dev` host, 32-hex or Cloudflare UUID. The only UUIDs are GitHub runner temp files, worker ids and artifact-storage links |

### Budget recalibration (local `config.json`, not yet pushed)

- **Per attempt, cache on:** 5 measured: tick 1 + v2-sync 4.
- **Per attempt, cache off:** 5. Measured 4 (tick 1 + v2-sync 3); raised to 5 because the build job took 60 s, at the rounding edge.
- **Reserve re-estimated from the measured job costs:**
  - lost dispatch 12, duplicate 6, delayed 20 (A with a 600 s hold: 14; 2 raises; B 4);
  - forced failure 4, old-run re-run 2, invalid token 1, rollback and restore 6;
  - removal with runner observers 32, cleanup 3.
  - Sum 86, plus 15 % margin = **99**, against the planning value of 130.
- **Latency ceiling:** 450 − 99 = 351.
- **Projection:** 15 dry run + 21 × 5 (20 successes + 1 failed allowance) + 5 × 5 cache-off + 99 = **244 of 450** (26 attempts, headroom 206). It fits.
- **Worst case at the 35-attempt cap:** 15 + 175 + 99 = 289, or about 319 with 10 failed attempts each polling 3 extra minutes. The attempt cap binds before the budget does.

## G3: activation (2026-12-04)

Owner-approved on 2026-12-04, with the absolute stop date 2026-12-16T00:00:00Z.

- **Push (Owner-approved), 20:10 UTC.** `main` 6286e24 → cbb49f11a02163b814f73f6298468882c03554a0, one commit with the Owner's noreply identity (scratch repository's local config). It contains exactly four files, each byte-identical on the remote to the reviewed local copy:
  - `config.json`: measured costs of 5 / 5 per attempt, reserve 99, stop date;
  - `scripts/collect.mjs`: billing counts each executed job once on re-runs;
  - `test/collect.test.mjs`: the fix's unit test;
  - `test/guard.test.mjs`: rule tests pinned to planning values, plus measured-config and stop-date tests.
  No workflow changed and `state` was not pushed. Checks before the push: local harness tests 38 pass; in the snapshot 37 pass and 1 is skipped (no catch-up workflow by design); `actionlint`, the redaction check and gitleaks are clean.
- **Readiness before arming:**
  - no `v2-sync` or other run queued or in progress;
  - `state`: desired cv=2, equal to production; no `stop.json`; 0 latency attempts; 0 scheduled ticks;
  - both tokens last used successfully at 20:01–20:02 UTC, expiring 2026-12-20, after the stop date;
  - projection 244 of 450.
- **Armed, 20:10:21 UTC:** repository variable `V2_SCHEDULE_ARMED=true`, set through the API with the Owner's authorization. The scheduler on `main`: cron `23 */3 * * *`, `concurrency: v2-scheduler` (never cancelled), arming guard in place, workflow active.
- **Pre-arming skip:** not observed. The scheduler was armed before the first cron slot (21:23 UTC).
- **Automatic stops in force:**
  - completion: 20 successful cache-on runs meeting the calendar rule, then 5 cache-off runs;
  - 35 attempts;
  - calendar: 2026-12-16T00:00:00Z, or first tick + 14 days if earlier;
  - budget: cumulative + next-run estimate > 351 (450 − reserve 99).
  The stop writes `stop.json` and disables the workflow. If the self-disable is refused, ticks become 1-minute no-ops until the Owner disables it.
- **Preliminary result not acted on:** the 132 s dry-run reading changes nothing. The sample is collected under the pinned configuration (Owner instruction).
- **Mac watcher:** tested in a plain login shell (Node 24.12.0; `sntp` offset 0.0036 s; production cv=2). Its target file is in the gitignored `.state/`.

## Owner Decision 2026-12-09: early closure with reduced scope

On 2026-12-09 the Owner approved closing V2 early with a reduced scope:

1. The measurement stops now. The evidence collected is enough to show that the measured configuration misses the 60-second target.
2. Not run, and not to be run in V2:
   - further latency runs and the 5 cache-disabled runs;
   - the Mac watcher cross-checks;
   - the ordering and failure scenarios;
   - the AC 4 removal and Access experiment.
3. The unverified removal safeguards are deferred to the coming architecture simplification and the implementation work that follows it. The V1 removal failure and the unresolved stale-cache risk stand. Removal safety is **not** verified.
4. All temporary resources are deleted.

**Why.** The Owner plans to simplify the architecture, the publishing requirements, the backlog and the workflow. All 11 runs took 116–158 s. More runs could only narrow the size of the miss; they could not change it into a pass.

## Latency window (2026-12-04 to 2026-12-09)

**Configuration:**
- `main` cbb49f1 in `<scratch-repo>`, pinned workload as in G2;
- dependency cache on;
- runner image 20261129.29.1 on every job;
- runner clock offsets (chrony) between −7e-8 s and 8e-6 s.

**Resolution:** about 1 s poll interval, plus 1 s jobs-API timestamps, plus the measured clock offset.

**Percentiles:** nearest rank.

| Attempt | T0 (UTC) | T0→visible (s) | T0→first job | Decide | Build | Deploy | Promotion→visible |
|---|---|---|---|---|---|---|---|
| a01 | 12-05 02:58 | 149.0 | 5.0 | 16 | 80 | 46 | 1.1 |
| a02 | 12-05 12:20 | 132.8 | 4.5 | 16 | 67 | 44 | 1.6 |
| a03 | 12-05 20:46 | 119.6 | 4.6 | 12 | 60 | 41 | 0.6 |
| a04 | 12-06 02:29 | 127.0 | 4.3 | 11 | 68 | 41 | 1.2 |
| a05 | 12-06 12:18 | 146.7 | 5.2 | 17 | 82 | 39 | 2.5 |
| a06 | 12-06 20:46 | 136.4 | 4.7 | 20 | 66 | 44 | 0.7 |
| a07 | 12-07 02:43 | 134.5 | 5.3 | 12 | 72 | 43 | 0.5 |
| a08 | 12-07 13:55 | 141.6 | 5.5 | 15 | 70 | 48 | 7.6 |
| a09 | 12-08 04:31 | 158.4 | 5.9 | 13 | 96 | 40 | 1.2 |
| a10 | 12-08 18:52 | 150.8 | 5.1 | 13 | 71 | 57 | 19.6 |
| a11 | 12-09 05:57 | 115.8 | 5.1 | 15 | 53 | 39 | 0.8 |

**Results, cache on (n = 11):**
- Success rate: 11 of 11. There were no failed or distorted attempts, so there are no recovery latencies to report.
- **p50: 136.4 s** (rank 6). Its distribution-free interval, ranks 2–10, is 119.6–150.8 s, at 98.8 % coverage.
- **p95: 158.4 s** (rank 11). With 11 runs this is the maximum: an estimate, not a bound.
- Compared with 60.0 s: **p50 > 60.0 s and p95 > 60.0 s.** This is a miss for the measured configuration and workload. It is not proof that 60 s cannot be reached.
- Cache-disabled runs: 0 of 5, not run.

### Step breakdown

Medians, with p95 in brackets.

| Segment | Median (p95) |
|---|---|
| Dispatch call | 1.3 s (1.6 s) |
| T0 → first job starts | 5.1 s (5.9 s) |
| Decide job | 15 s (20 s), of which `setup-node` took 6 s and the decision itself 1 s |
| **Build job** | **70 s (96 s)** |
| **Deploy job** | **43 s (57 s)** |
| Promotion → visible | 1.2 s (19.6 s) |

**Build job:**
- Chromium install for the accessibility gate: **26 s (43 s)**.
- Static export: 10 s.
- Dependency-cache restore: 7 s.
- `setup-node`: 6 s.
- Dependency install: 3 s.
- The four Verify gates: about 4.3 s together:
  - accessibility 4.1 s;
  - schema 0.10 s;
  - scan 0.04 s;
  - links 0.04 s.

**Deploy job:**
- wrangler install: **12 s (14 s)**.
- Check and promote: 8 s, of which the upload took 5.7 s.
- `setup-node`: 6 s.
- The check-to-promotion window, AD-10's residual race: **6.6 s (8.7 s)**.

**What dominates.** GitHub Actions orchestration, runner and tool setup make up roughly two thirds of the time:
- queueing, the job gaps and three job setups;
- three `setup-node` runs;
- the Chromium and wrangler installs.

The actual work takes about 25 s: building the export, the gates, the upload with promotion, and visibility. Cloudflare serves the new version about 1 s after promotion, most of the time. These shares are approximate: sums of medians are not the median of the sums.

**Not measured by V2.** The product API's path from Publish to dispatch and the export fetch are outside the measurement. The harness's own dispatch call is inside it, timed from T0. **NFR-PUB-1 is not met, verified or established by V2.** OQ-2 stays open for 9.13 and the PRD revision.

### Scheduler reliability (GitHub cron)

The schedule was `23 */3 * * *`. Between the first slot (12-04 21:23 UTC) and the last tick (12-09 05:57 UTC), there were 34 slots:
- **11 of the 34 slots produced a tick;** 23 had no tick.
- Each tick started 30–177 min after the slot it is attributed to, with a median of 143 min.

**Calendar rule, not met:**
- spacing, the per-day limit, off-the-hour starts and the number of dates (5) are met;
- the UTC windows are not: 00–06 had 5 runs, 12–18 had 3, 18–24 had 3, and **06–12 had 0**.

GitHub's scheduled workflows are best effort, so they cannot serve as a precise scheduler or as the AD-11 catch-up timing mechanism without margin.

**Stop.** The automatic stop never fired; `stop.json` was never written. The scheduler was stopped by hand under the Owner Decision: at 16:29 UTC, `V2_SCHEDULE_ARMED=false` was set and the workflow was disabled. Nothing was queued or running. The workflow's self-disable was therefore never exercised.

## Decision ladder

p50 and p95 both exceed 60.0 s, so the ladder applies: caching, then a PRD revision via PRD-H6, then incremental delivery.

**Rung selected by the Owner: the PRD revision.** The revised publishing requirements are decided in the Personal Portfolio Simplification, not here.

**Caching was not taken as the next rung.** Setup and tool installs dominate the time. Removing them is an estimate, not a measurement, and is not expected to bring a 136 s median under 60 s.

## Cost and cleanup

**Billed GitHub Actions minutes: 71 of 450.** Each job is rounded up to a whole minute and every run is counted once.

| Phase | Minutes |
|---|---|
| G2 dry runs | 15 |
| Latency window (11 ticks, 11 `v2-sync` runs) | 53 |
| Cleanup (`delete-project`, `list`, `verify-revoked`) | 3 |

By workflow: `v2-sync` 53, `v2-scheduler` 12, `v2-ops` 6.

**Cloudflare: $0.** Only Free plans were used and no paid feature was enabled. This is the cost position the Owner confirmed at G1.

**Owner effort:** not recorded.

| Date (UTC) | Step | Done by | Result |
|---|---|---|---|
| 2026-12-09 16:29 | Scheduler disarmed (`V2_SCHEDULE_ARMED=false`) and `v2-scheduler` disabled; 0 runs queued or in progress | Claude (Owner-approved) | Done |
| 2026-12-09 16:30 | Before any deletion: ledger copied, then the final `collect` (a11 outcome, billing) and `analyze report` | Claude | Done |
| 2026-12-09 16:30 | `v2-ops delete-project`. The DELETE returned 200; an immediate GET still returned 200. A later `v2-ops list` got 404 "Project not found", and the `pages.dev` hostname no longer resolves | Claude (Owner-approved) | Deleted |
| 2026-12-09 | Both Cloudflare tokens (`v2-deploy`, `v2-observe`) deleted. The Zero Trust Access application of the preview domain deleted | Owner (dashboard) | Done (Owner-reported) |
| 2026-12-09 16:40 | `v2-ops verify-revoked`: both tokens got 401 on `/user/tokens/verify`, on the account `tokens/verify` and on the Pages projects list | Claude | **Revoked (401) confirmed** |
| 2026-12-09 | Final `collect` after the cleanup runs: 71 billed minutes | Claude | Done |
| 2026-12-09 | `<scratch-repo>` deleted, with its secrets, variable, workflows and `state` ledger | Owner; confirmed by Claude at 16:48 UTC (API 404, absent from the repository list) | Deleted |

The downloaded ledger and the results stay in the gitignored `v2-harness/.state/` and are not committed.

The harness, with its scenario scripts, remains in `v2-harness/` as unexecuted input for 9.13. It is untested against real scenarios.

## Acceptance criteria

| AC | Status | Basis |
|---|---|---|
| 1. Latency, at least 20 runs under the calendar rule | **Partial** | 11 of 20 successful runs. The calendar rule is not met (06–12 UTC empty). 0 of 5 cache-disabled runs. The watcher cross-checks were not run. Every attempt is reported, with T0, per-step timings, T_visible, the resolution and the percentile limits. The Verify gates are timed. Enough to establish the miss (Owner Decision 2026-12-09) |
| 2. Step breakdown and ladder | **Met** | The dominating steps are named and each gate is timed. The exclusions from the product latency are stated. The miss is stated for the measured configuration only. The ladder is laid out and the PRD revision selected. NFR-PUB-1 is not claimed |
| 3. Ordering and failure scenarios | **Not run** | Owner Decision 2026-12-09. G2 observations only, not scenario results: the read-only version read from deployment metadata (writes refused with 403); production-branch Direct Upload promotes immediately; one re-run deploy was refused by the version and ancestry check. Not established: upload without promotion, conditional promotion, lost dispatch, duplicate, delayed, forced failure, unreadable host, identity after rollback |
| 4. Removal and Access from outside | **Not run** | Owner Decision 2026-12-09. The V1 removal failure stands: removed files stay public for up to about 7 days on `pages.dev`, with no purge. The stale-cache risk is unresolved. **Removal safety and the Access safeguard against stale copies are not verified.** Cache headers were observed only in G2, for HTML and `version.json` (`public, max-age=0, must-revalidate`) |
| 5. Wrap-up and cleanup | **Met** | 71 of 450 minutes and $0 Cloudflare. Scheduler stopped. Both tokens revoked, with 401 confirmed. The project, its Access application and `<scratch-repo>` are deleted. Harness stored. Redaction check and gitleaks are clean on this record |
| 6. Verdict | **Met** | Owner verdict below, dated 2026-12-09 |

## Verdict

**Proposed (Claude):**
- V2 answers its latency question for the measured configuration: Publish→visible through a three-job GitHub Actions `site-sync` misses 60 s, with p50 136.4 s and p95 158.4 s.
- The AD-10, AD-11 and AD-12 ordering, failure and removal behaviour stays **unverified**.
- The host choice is not reopened, because no hard scenario failed: none ran.
- The V2 gate is **not passed**: `gate_status` stays `pending`.

**Owner verdict, 2026-12-09:** early closure accepted with the reduced scope above. The PRD revision is the selected rung, to be decided in the Personal Portfolio Simplification. Removal safeguards are deferred, and removal safety is not claimed.

**Owner teach-back, 2026-12-09:** "The experiment demonstrates that GitHub Actions orchestration, runner setup and build tooling dominate publishing latency, while Cloudflare promotion itself is fast. GitHub cron delivery is unreliable enough that it cannot be treated as a precise scheduler. The original one-minute publishing requirement is disproportionate to the practical needs of this personal portfolio and should be reconsidered."
