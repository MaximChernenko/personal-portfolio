---
title: 'V2: how long does Publish→visible take, and do ordering, failure and removal behave as designed?'
type: 'chore'
ticket: '2'
created: '2026-12-04'
status: 'done'
baseline_revision: '044d575a36455392d0d80054ea7f66c419549f01'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/tickets/spike-v2-how-long-does-publish-visible-take-and-do-ordering-failu.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** AD-10, AD-11 and AD-12 stay Approved-conditional, and OQ-2/PRD-H6, 2.11 and epic 9 wait, because nobody has measured Publish→visible on the selected host (Cloudflare Pages, Direct Upload) or exercised ordering, failure and removal there. Gate status: **not run, pending**.

**Approach:** A minimal `site-sync`-shaped harness (Decide → Build with the four Verify gates → Deploy with pre-promotion check → external observe) runs in one private scratch repository against one temporary Pages project. An auto-stopping scheduled workflow takes the unattended latency runs. The scenarios and the removal run in one Owner-attended session. Then cleanup, and evidence with a proposed verdict for the Owner. The ticket's Approach, Rules and ACs 1–6 are binding and are not restated here.

## Boundaries & Constraints

**Owner decisions (2026-12-04):**
- The plan is kept whole (about 4,500 tokens), with its phases and approval gates kept distinct.
- The 450 billed-minute cap covers everything in the scratch repository: preparation, dry runs, scheduler jobs, normal and cache-disabled measurements, scenarios, removal and cleanup. CI in the product repository, for this PR and after the merge, is tracked and reported separately.
- The 35-attempt ceiling includes the 5 cache-disabled attempts.
- The projection is recalibrated from the measured dry runs. Budget for the remaining mandatory scenarios and cleanup is always preserved. Neither the budget nor the attempt limit is ever raised automatically.
- Scheduled latency attempts never overlap one another or any other `v2-sync` run.

**Always:**
- Ticket caps are hard stops, never extended automatically: 10 h Owner effort, 14 calendar days from the first measurement run, 450 billed Actions minutes (each job rounded up to a whole minute), $0 Cloudflare, 35 scheduled latency attempts.
- Every Owner step in the ticket's "Human part" stays with the Owner. Each external step waits for its gate in Design Notes. Claude pushes to the scratch repository only after the Owner explicitly authorizes that push.
- Credential isolation: the observe token is used only by Decide, the deploy token only by Deploy and the write actions of `v2-ops`, and the Build job has no secret. `GITHUB_TOKEN` gets per-job least `permissions`, with `permissions: {}` at workflow level.
- Every attempt is kept; nothing is retried or replaced silently. Evidence and committed results are redacted (AD-22). Spike code stays in `evidence/v2-harness/`.

**Never:** Reopening the host choice or the V1 removal verdict. Calling NFR-PUB-1 met. Building a production pipeline, fencing, CAS or custom edge routing. Paid features, custom domains, DNS, broader token scopes. Configuring cache policy (9.11). Reporting Access as a purge. Running this repository's `ci.yml` in the scratch repository. Committing, staging or pushing to this repository without the Owner's request.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Latency attempt | Tick raises desired N, takes T0, dispatches | N observed at production ≤ 15 min after T0; per-step timings recorded | Over 15 min or error → failed attempt; recovery latency from its T0 to the first observation ≥ N |
| Duplicate | Two runs for N | Second run: Decide reports in sync, no promotion | Second promotion of N → fail |
| Delayed | Run A (N) held before its check, outside the concurrency group; run B (N+1) promotes | A's pre-promotion check refuses; N+1 keeps serving | A promotes → fail, AD-10 residual race recorded |
| Old-run re-run | Re-run the deploy job of an older run after a newer promotion | Check refuses (production > ours) | Promotes → fail |
| Forced failure | `force_fail=scan` plants a marker | Scan blocks before upload; run fails visibly; old version serves | — |
| Unreadable host | Decide uses an invalid observe token | Reports "Not confirmed", not failed; Build and Deploy skipped | Any promotion → fail |
| Lost dispatch | Raise N without dispatch; temporary 5-min schedule | Scheduled run catches up; schedule delay recorded | Not caught up within the session → fail |
| Rollback | API rollback to the previous production deployment | Metadata names the rolled-back version; the next run restores N | Identity mismatch → fail |
| Overlap guard | A tick fires while a `v2-sync` run is queued or in progress, or another tick is running | No raise and no dispatch; recorded as a skipped tick, not an attempt | A dispatch while another run is active → that attempt is flagged as distorted and reported, never dropped |
| Budget or calendar stop | Cumulative billed + largest run > the latency ceiling, or the cap date reached | Tick dispatches nothing, records the reason, disables the scheduler | Self-disable refused → tick stays a no-op; Owner disables |

</frozen-after-approval>

## Code Map

- `apps/site/package.json` `build:export`, `apps/site/app/site-export.ts` (`readSiteExport`), `apps/site/scripts/finalize-export.mjs`: build with `SITE_EXPORT_FILE=<generated export>`. Output `apps/site/out/` (`trailingSlash: true`). Routes `/`, `/{en,uk}/`, `/{en,uk}/work/<slug>/`, per-locale 404s. Not modified.
- `packages/contracts/src/project-render-model.ts`: `exportSchema`, `EXPORT_SCHEMA_VERSION = 1`, shape `{exportSchemaVersion, contentVersion, commit (40 hex), projects[]}`. Runs from `dist/` after `pnpm build:contracts`. The schema has no media, so the generator writes `out/media/<slug>.png` and `out/version.json` after the build.
- `apps/site/fixtures/site-export.json`: a valid Project shape for the generator to copy (3 Projects); its `fixture-*` slugs are not reused.
- `e2e/support/axe.ts`: `AXE_TAGS` and serious/critical blocking. Copy the tags into the harness, citing the source, instead of importing TS from `e2e/`. `@axe-core/playwright` 4.14.0 and `@playwright/test` 1.65.0 are root devDependencies.
- No internal-link checker or anonymization/Owner-only scan exists. The harness adds minimal ones.
- `.github/workflows/ci.yml`: SHA-pinned actions (checkout v7.0.1, setup-node v7.1.0), `node-version-file: .nvmrc`, `npm i -g pnpm@12.18.0`. Mirror this style. Excluded from the scratch snapshot.
- `evidence/v1-harness/hosts/{probe,watch}.mjs`, `hosts/cloudflare/run.mjs`: redaction-refusing probe, 1 s watcher, wrangler wrapper with explicit `--commit-hash`/`--commit-message`. Copy the patterns, don't import (V1 harness is disposable).
- `evidence/v1-host-capabilities.md` C2, C5, C6, C11: stale edge copies (`s-maxage=604800`, `HIT`), identity via `canonical_deployment` + `deployment_trigger.metadata`, rollback NOT RUN. Read-only.
- `_bmad-output/` is outside ESLint, Prettier, Vitest and the workspace. `tooling/ci-scope.mjs` classifies `.mjs`/`.yml` there as non-docs, so this story's PR runs full CI (V1 precedent).
- Versions: Node 26.13.0, pnpm 12.18.0. Wrangler is pinned to the latest 4.x at Build (4.171.0 on 2026-12-03, engines `node >=22.12`).

## Tasks & Acceptance

**Execution (Phase A, no accounts):**
- [x] Branch `story/2-2-v2-publish-visible` from `main`, carrying the uncommitted CI closure and refinement files. They are committed first, as separate docs commits, only when the Owner asks.
- [x] `evidence/v2-harness/config.json`: pinned versions, cron, caps, scenario reserve, success timeout. Every script reads it.
- [x] `evidence/v2-harness/scripts/generate.mjs`: deterministic export (10 Projects, both locales, a per-version content change on one fixed page), Owner-only data kept outside the export, media, `version.json`, `--omit <slug>`, `--force-fail scan`.
- [x] `evidence/v2-harness/scripts/gates/{schema,a11y,links,scan}.mjs`: the four Verify gates. a11y runs axe through Playwright Chromium on 5 pages (`/en/`, `/uk/`, one Project per locale, `/en/404.html`); the others check the static `out/`. Each prints its own duration.
- [x] `evidence/v2-harness/lib/{stats,guard,check}.mjs` + `test/*.test.mjs` (`node:test`):
  - nearest-rank p50/p95 and the median CI by order statistics for any n;
  - the calendar rule;
  - stop conditions, including budget, reserve and the cache-off estimate; the overlap guard;
  - the pre-promotion decision: version ≤ ours, commit ancestor-or-equal, unreadable → not-confirmed.
- [x] `evidence/v2-harness/scripts/{host,observe,scheduler,collect,analyze,watch,mark,redact-check,local-run}.mjs` and `scripts/snapshot.sh`, as Design Notes describe.
- [x] `evidence/v2-harness/workflows/v2-{sync,scheduler,ops,catchup}.yml` and `README.md`: disposable, a runbook, and the Owner steps.

**Execution (Phases B–G, external, each behind its gate; budget per Design Notes Budget):** provisioning, dry runs, unattended window, attended session, cleanup, then `evidence/v2-publish-visible.md` with a proposed verdict and an empty Owner verdict. After the verdict: the epic and initiative Notes lines, `docs/contribution-log.md` LR-2, and the Owner Learning Summary.

**Acceptance Criteria (build-level; the spike's own ACs are ticket ACs 1–6, an external gate):**
- Given the harness, when `node --test` runs, then every stats, guard and check case passes, including n = 20 (median CI = 6th–15th, p95 = 19th) and a budget stop before the ceiling.
- Given a local pipeline run, when the generator, site build and the four gates run, then 20 Project pages and `version.json` exist and all gates pass. With `--force-fail scan` the scan exits non-zero before any upload step.
- Given `snapshot.sh`, when the scratch tree is produced, then `.github/workflows/` holds only `v2-sync.yml`, `v2-scheduler.yml` and `v2-ops.yml`, and there is no `_bmad*`.
- Given the evidence and `v2-harness/`, when `redact-check.mjs` and `gitleaks dir` run, then zero hits.

## Design Notes

**Shape.** `v2-sync.yml` (`workflow_dispatch` with inputs `attempt_id`, `t0_ms`, `state_sha`, `dep_cache`, `force_fail`, `observe_mode`, `hold_seconds`, `own_group`; also `workflow_call`). Workflow-level `concurrency: v2-prod` without cancel; `own_group` gives the delayed-scenario run its own group, to simulate an unserialized run.
- *Decide* (observe token): reads desired N from the `state` branch (at `state_sha` if given), and production identity from `canonical_deployment.deployment_trigger.metadata` (`commit_message: cv=<N>`, `commit_hash`). Outputs in-sync / build / not-confirmed.
- *Build* (no secret): restores the fixed-key dependency cache (pnpm store + Playwright browsers) unless `dep_cache=off`. Runs `build:contracts`, generate, `build:export`, the gates, then uploads `out/` (1-day retention).
- *Deploy* (deploy token): downloads the artifact; optional hold; re-reads production and applies `lib/check.mjs`; `wrangler pages deploy --branch <production> --commit-hash --commit-message cv=N`; then polls `version.json` and the changed page with a cache-buster every 1 s until both show N or T0+15 min. Writes `observation.json` (ms markers: Verify end, upload, check, promotion, T_visible, `ImageVersion`, clock offset).

**Scheduler.** `v2-scheduler.yml` runs on cron `23 */3 * * *`: 8 runs per day, 3 h apart, at :23, two in each 6-hour UTC window. About 20 successes plus 5 cache-off runs take ~3.2 days. The scheduler has `concurrency: v2-scheduler` without cancel, so ticks never run in parallel. Each tick does, in order:
0. Overlap guard: if any `v2-sync` run is queued or in progress, record a skipped tick and exit.
1. Collect the outcomes of earlier attempts from their observation artifacts, and the billed minutes for all runs in the repo from the jobs API (`ceil(job duration / 60 s)`; the `timing` endpoint is closing down). Write both to `state/ledger.jsonl`.
2. Apply `lib/guard.mjs`.
3. Raise N, then commit it to `state`.
4. Take T0.
5. Dispatch with `gh workflow run` (`return_run_details` gives the run id).

On a stop it records the reason and runs `gh workflow disable`. If the self-disable is refused, every later tick is a 1-minute no-op until the Owner disables the workflow. Overlaps are also prevented by timing. `v2-sync` job `timeout-minutes` (Decide 5, Build 20, Deploy 20, observation capped at T0+15 min) end every run well within the 3 h between ticks. No manual `v2-sync` or tick runs while the schedule is enabled: dry runs happen before G3, scenarios after the stop. Backstops: the stop date from config, then token expiry. Permissions: `contents: write`, `actions: write`. No Cloudflare secret.

**Budget.** All scratch-repository jobs count against 450, each rounded up to a whole minute and computed from the jobs API.
- **Latency ceiling** = 450 − reserve. Dry runs count toward cumulative minutes. The guard dispatches only while cumulative + next-run estimate ≤ the ceiling. The next-run estimate is the largest run so far. During the cache-off phase it is the larger of that and the measured cache-off dry run.
- **Reserve:** the itemized cost of the remaining mandatory steps: lost dispatch with catch-up ticks, duplicate, delayed, forced failure, re-run, invalid token, rollback with restore run, removal with the runner observer at 2 × 10 min, the cleanup actions, plus a 15 % margin. The planning value is 130 min.
- **Planning estimate:** about 9 min per attempt and about 40 for dry runs. A worst case of 35 attempts (about 315) + 40 + 130 = 485 > 450. So the budget, not the attempt limit, binds first: about 31 attempts at most. 35 and 450 stay ceilings.
- **Recalibration at G2:** the dry runs include one cache-on and one cache-off `v2-sync` run. They measure the per-attempt cost (tick + run) for both cache modes. The scenario item costs are re-estimated from the measured job costs. `config.json` gets the measured reserve and per-attempt values. A projection must show that 20 successful + 5 cache-off attempts + reserve ≤ 450, with at least 1 failed-attempt allowance. If it does not, Claude reports the options to the Owner at G3 and does not enable the schedule. Nothing is ever raised automatically.
- **During the session:** each scenario runs only if cumulative + its measured cost ≤ 450 − the cost of the scenarios still pending and cleanup. Cleanup actions have absolute priority.
- **Final reconciliation** against the Owner's GitHub usage page.

**Timing.**
- T0 is taken on the scheduler runner and T_visible on the deploy runner. Both clocks are NTP-synced; each job records its offset where `chronyc` exists.
- Step times come from the jobs API, at 1 s resolution.
- Stated resolution: about 1 s poll plus 1 s API plus the measured skew.
- Three runs are cross-checked with `watch.mjs` on the Owner's Mac, with the local clock offset recorded.
- Dropped triggers are the expected cron slots with no tick, annotated against githubstatus.com history.

**Scenarios** run in the attended session after the window auto-stops, so the scheduler is already off. The old-run re-run uses `gh run rerun <id> --job <deploy-job-id>`, which reuses the old artifact within its 1-day retention. `v2-catchup.yml` (cron `3-58/5`, calls `v2-sync`) is committed to the scratch repo only for the lost-dispatch scenario and removed right after. Rollback, listing, deletion, project deletion and the revoked-token check go through `v2-ops.yml`.

**Removal.**
1. Warm the cache: probe the page and media until they are served from the cache, from both vantage points: the Mac and a `v2-ops` runner capped at 10 min.
2. Publish without the Project.
3. Record stale copies, with and without a cache-buster.
4. `v2-ops delete-superseded`, then confirm each deletion through the API.
5. The Owner saves the Access path rule; `mark.mjs` timestamps it, and both observers poll every 2 s. Then the lift, the same way.
6. Classify each URL per ticket AC 4, and record the headers per output type.

**Mechanisms resolved by documentation (2026-12-04; each is confirmed again during the dry runs):**
- Read-only Pages permissions exist: "Pages Read" and the narrower "Pages Metadata Read". Both cover GET deployments; create, delete and rollback need Pages Write. So the open question needs no Owner decision. The observe token uses the narrowest group that can read `canonical_deployment`.
- `GITHUB_TOKEN` with `actions: write` can dispatch: `workflow_dispatch` is a documented exception to the no-new-runs rule. No extra credential is needed.
- No conditional promotion exists.
- No promote-a-preview API exists; rollback accepts only production deployments. So "upload without promotion" is recorded as not available.

**Empirical checks (dry runs, before the window):**
- that read-only tokens are refused on writes;
- that Metadata Read can read the project;
- that a production-branch deploy promotes immediately;
- that the workflow can self-disable;
- that the dispatch return field is the run id;
- whether a job re-run reuses inputs and the artifact;
- `canonical_deployment` after a rollback (during the session);
- whether the current production deployment can be deleted (not attempted; recorded as untested);
- Access on production per-deployment URLs.

**Owner-assisted steps.** G1–G4 are gates. Nothing starts before its gate.
1. **G1 (authorization):**
   - the Owner authorizes provisioning;
   - Claude records the Actions quota, the $0 Actions budget and the $0 Cloudflare position, all confirmed by the Owner.
2. **Scratch repository:** the Owner creates the private scratch repository and sets Actions → Workflow permissions to "read" with PR approval off. The Owner then authorizes Claude to push the `snapshot.sh` output, and only that, to it.
3. **Pages project:** the Owner creates the Pages project in the dashboard (Direct Upload, production branch `main`) and turns on "Restrict previews".
4. **Tokens:** the Owner creates two account-scoped tokens, expiring no later than the creation date plus 16 days:
   - `v2-deploy`: Pages Edit;
   - `v2-observe`: Pages Metadata Read, or Pages Read if the dry run needs it.
5. **Secrets:** the Owner enters `CF_ACCOUNT_ID`, `CF_PAGES_PROJECT`, `CF_DEPLOY_TOKEN` and `CF_OBSERVE_TOKEN` as repository secrets. Token values never pass through Claude.
6. **G2 (dry runs):** at most 3 manual `v2-sync` runs (one with the cache off) and 1 manual tick, capped at 40 min. Then the empirical checks and the budget recalibration (Budget).
7. **G3:** the Owner approves enabling the schedule; the first tick starts the calendar cap. The Owner runs `watch.mjs` for 3 runs and may glance at the runs once a day.
8. **G4 (attended session, about 3 h):** the scenarios, then the removal. The Owner saves and lifts the Access rule.
9. **Cleanup:** disable the scheduler, then `v2-ops delete-project`, unless the Owner keeps it. The Owner revokes both tokens. `v2-ops verify-revoked` must show 401 for both. Then the Owner deletes the scratch repository and the Access path application.

Owner effort estimate: 7.5 h plus a 1 h reserve, within the 10 h cap. **Parallel work:** the unattended window needs no Claude session. 3.1 is built in a separate git worktree off `main`.

## Verification

**Commands (Phase A, stable tree):**
- `node --test _bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/v2-harness/test/` -- expected: all pass
- `pnpm build:contracts && node <v2-harness>/scripts/local-run.mjs` and `… --force-fail scan` -- expected: 4 gates pass and print timings; the forced run exits non-zero at scan
- `actionlint <v2-harness>/workflows/*.yml` (`brew install actionlint` if missing) -- expected: no errors
- `bash <v2-harness>/scripts/snapshot.sh --dry-run` -- expected: only the three v2 workflows; no `_bmad*`
- `node <v2-harness>/scripts/redact-check.mjs && gitleaks dir <v2-harness>` -- expected: zero findings
- `pnpm format:check && pnpm lint` -- expected: pass. Playwright is not rerun: no served page or e2e file changes.

**Manual checks:** the dry-run records for the empirical checks; the evidence against ticket ACs 1–6; the Owner's dated verdict.

## Phase A Build Record (2026-12-04)

**Status: Phase A implemented, reviewed (lens `quick`) and verified locally. Frontmatter `built` covers Phase A only. Phases B–G not started: nothing provisioned, nothing pushed, nothing measured, no credentials. Gate: not run, pending. Next: G1 (Owner).**

- Branch `story/2-2-v2-publish-visible` (from `main` at 044d575); the CI closure, refinement, plan and harness files are uncommitted, waiting for the Owner's request.
- Harness: `evidence/v2-harness/` (`config.json`, `lib/`, `scripts/`, `scripts/gates/`, `test/`, `workflows/`, `README.md` runbook with the Owner steps, `.gitignore` for `.state/` and `.work/`).
- Implementation choices within the plan:
  - `v2-catchup.yml` starts `v2-sync` by dispatch instead of `workflow_call`: no Cloudflare secret in the catch-up job, each catch-up is an ordinary `v2-sync` run under `v2-prod`, and `actionlint` resolves it from the harness folder. `v2-sync.yml` keeps `workflow_call`.
  - The removal publish's omitted Project travels in the state branch's `desired.json` (`omit`), set by `v2-ops raise`.
  - Manual-tick attempts are dry runs: minutes count, not latency attempts. Distorted attempts stay in the percentiles, flagged; `analyze.mjs` adds a summary without them.
  - "At least 3 calendar days" = distinct UTC dates holding a successful cache-on run.
  - `host.mjs deploy` refuses any wrangler other than the pinned 4.171.0 and aborts on a Pages-to-Workers delegation, as in V1.
  - The observe token is also used by the read-only `v2-ops list` and `check-readonly` jobs (least privilege for reads; `check-readonly` must use it by definition). The deploy token stays with Deploy and the write actions.
  - Recovery latency: after the T0+15 min deadline, Deploy keeps polling up to 3 min (never beyond poll start + 15 min) to record a late sighting; the attempt stays failed. A failed attempt can bill up to 3 extra minutes; G2 recalibration covers it.
  - Delayed scenario: A holds 600 s and B is dispatched as soon as A's Decide completes; its cost (above the 24-min planning item) is re-estimated at G2. If B has not promoted when A checks, the run is inconclusive, not a host result.
  - G2 stop condition: the schedule is not enabled unless the manual tick records `runIdSource: return_run_details.workflow_run_id`.
- Assumptions left to the G2 dry runs are listed in the harness README.
- Phase B (after G1, 2026-12-04): `v2-scheduler` runs on schedule only when the repository variable `V2_SCHEDULE_ARMED` is `true` (set at G3), so no tick, cost or calendar start happens between the push and G3. `test/config.test.mjs` finds the workflows in both layouts (product repo and scratch snapshot). G1 facts and the provisioning log: `evidence/v2-publish-visible.md`.

**Verification (final tree after review patches; Node 26.13.0, pnpm 12.18.0):**
- `node --test …/evidence/v2-harness/test/` -- 34 pass, 0 fail (n = 20: p50 10th, p95 19th, median CI 6th–15th; budget stop at 311 + 10 > 320; matrix rows: duplicate, delayed, re-run, unreadable, overlap/distorted, timeout/recovery, budget and calendar stops; config/workflow consistency).
- `pnpm build:contracts && node …/scripts/local-run.mjs` -- exit 0; 20 Project pages and `version.json`; schema, a11y (5 pages), links, scan PASS with timings.
- `… local-run.mjs --force-fail scan` -- exit 1 at gate:scan; upload never reached.
- `actionlint …/workflows/*.yml` (1.7.12) -- no errors.
- `bash …/scripts/snapshot.sh --dry-run` -- workflows: v2-ops, v2-scheduler, v2-sync only; 0 `_bmad*` paths.
- `node …/scripts/redact-check.mjs && gitleaks dir …/v2-harness` -- 0 findings; no leaks.
- `pnpm format:check && pnpm lint` -- pass. Playwright not rerun: no served page or e2e file changed; `apps/site/out` restored.
- Matrix rows that are external by nature (lost dispatch, rollback, forced failure on a runner) are verified only in Phases B–G.

## Review Triage Log

Lens `quick`, iteration 0 (2026-12-04). Paths relative to `evidence/v2-harness/`.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | Delayed scenario: 300 s hold is shorter than B's full run, so A's check would still see N−1 and promote (harness timing, not host) | medium | README step 3 dispatches B only after A is holding; B needs Decide+Build+Deploy (~9 min planned) > 300 s; `host.mjs deploy` checks right after the hold | patch |
| 2 | `check-readonly` passes any write status other than 404/200 (400, 405, 5xx, network error) | medium | `host.mjs` check-readonly fails only on 404/200; the empirical check needs an explicit 403 | patch |
| 3 | A transient observation-artifact download error records a successful attempt as failed, permanently | medium | `downloadObservation` returns null on any `gh` failure; `collect` writes `failed`; attempts with an outcome are never revisited | patch |
| 4 | README promises run-id matching when `return_run_details` returns no id; nothing implements it and every attempt would count as failed | medium | `collect` writes `dispatch failed: no run id` for any attempt without `runId`; `analyze` does no matching | patch (README: G2 stop condition) |
| 5 | A tick that crashes (gh API error, push failure) leaves no tick record and is reported as a dropped trigger | medium | `collect`'s `gh()` and `commitState` throw before any tick record; `analyze` counts slots without tick records as dropped | patch |
| 6 | T0's runner clock offset is never recorded; only the deploy runner's | low | `clockOffset()` is called only in `observe.mjs`; plan Timing says each job records its offset | patch |
| 7 | Recovery poll past T0+15 min: with no T0 the poll alone can last 17 min and hit the 20-min Deploy timeout before `observation.json` is written | medium | `pollEndCapMs = min(max(deadline,start)+3, start+17)`; without T0 deadline = start+15 → start+17, plus setup and upload | patch |
| 8 | Access redirect `Location` values are partly redacted (team domain, `kid` survive) or discarded as `<external>`, losing the "blocked by Access" signal | medium | `observe.mjs probe` redacts only known hosts; `redact-check` has no Access-domain pattern | patch |
| 9 | No collect/budget path after the window stops: scenario, ops and cleanup minutes never reach the ledger; `scenarioAllowed` has no CLI; `gh run download` lacks `--repo` | medium | billing reaches the ledger only inside a tick; README step 8 names `scenarioAllowed` with no entry point | patch |
| 10 | `analyze report` never evaluates the calendar rule required by ticket AC 1 | low | `report` computes percentiles etc. but never calls `calendarRule` | patch |
| 11 | Runner image version recorded only on promoted runs and only for the deploy runner | low | `ImageVersion` read only in `observe.mjs poll`, which runs only when promoted | patch (deploy record + README pointer to each job's "Set up job" log) |
| 12 | AC 4 "static assets" output type has no probe target | low | default `observe_paths` cover HTML, `version.json`, media only | patch (README) |
| 13 | Workflows hard-code cron, wrangler/pnpm versions and cache key; drift from `config.json` would corrupt dropped-trigger and delay analysis | low | `analyze.mjs` derives slots from `cfg.schedule.cron`; nothing checks agreement | patch (consistency test) |
| 14 | Credential scoping: observe token also used by `v2-ops list`/`check-readonly`; identifiers in workflow-level env; account id written into the `deployments` artifact | low | list/check-readonly are reads and least-privilege (plan rule is narrower than its own Design Notes); account id in `redactCheck` is not needed (URLs never contain it) | patch (drop account id from artifact; record the observe-token use as a choice); env part rejected (identifiers, documented) |
| 15 | Plan status `in-review` contradicts the Build Record's "stays `in-progress`" | low | fix is an edit to this build's plan | rejected (the Build Record is rewritten at presentation) |
| 16 | `watch.mjs` watches only `version.json`, while T_visible uses two signals | false | `observation.json` keeps `versionFirstMs` separately, so the Mac cross-check compares like with like | rejected |

## Completion (2026-12-09)

**Owner Decision 2026-12-09: early closure with reduced scope.**
- The latency window was stopped after 11 attempts.
- The cache-disabled runs, watcher cross-checks, ordering and failure scenarios and the AC 4 removal and Access test were not run.
- The removal safeguards are deferred to the Personal Portfolio Simplification and the implementation that follows it.
- All temporary resources were deleted.

**Results** (`evidence/v2-publish-visible.md`):
- 11 of 11 runs succeeded: p50 136.4 s, p95 158.4 s, both over 60.0 s.
- AC 1 partial; AC 2 met; AC 3 and AC 4 not run; AC 5 and AC 6 met.
- 71 of 450 billed minutes; $0 Cloudflare.
- Selected ladder rung: the PRD revision.
- `gate_status` stays `pending`: the V2 gate is not passed. Removal safety and NFR-PUB-1 are not claimed.

**Cleanup:**
- scheduler disarmed and disabled;
- final collect done before any deletion;
- Pages project deleted (API 404, hostname gone);
- tokens revoked by the Owner (`verify-revoked`: 401 for both);
- Access application deleted by the Owner;
- scratch repository deleted by the Owner.

**Status.** `done`, authorized by the Owner on 2026-12-09 under DoD item 9 and the spike DoD: the acceptance criteria as reduced by that Owner Decision, plus the dated verdict.
- No new review cycle: the Owner directed the closure straight away. The Phase A Quick review and its triage stand.
- **PR #45** (`story/2-2-v2-publish-visible`, head `2efd913d35c39130dbcf8f94c3e81303c1fdec59`):
  - The PR CI run `48353858244` (classifier `full`) passed all ten jobs in 2m25s.
  - The Owner approved the merge at the reviewed head. Before merging, the head, all ten checks and the mergeability (`MERGEABLE`, `CLEAN`) were reconfirmed.
  - Merged with a merge commit pinned by `--match-head-commit`, on 2026-12-09 at 16:53:07 UTC, as `c55844f3cde3f2530bfdb6824cde970fdb5805a2`.
  - The PR also carried the Story 3.1 closure `dca75d0` (through the merge `1cb4b37`).
- **`main`:** the push run `48354685973` on `c55844f` passed all ten jobs in 3m11s.

  | Job | PR | `main` |
  | --- | --- | --- |
  | Change scope | 16s | 16s |
  | Checks | 1m49s | 1m21s |
  | Tokens | 17s | 21s |
  | Secret scan | 10s | 18s |
  | Dependency audit and public bundle | 30s | 23s |
  | Integration (PostgreSQL 18) | 1m11s | 1m10s |
  | Integration (PostgreSQL 17) | 1m9s | 1m19s |
  | Browser and accessibility (chromium) | 1m28s | 1m31s |
  | Browser and accessibility (firefox) | 1m32s | 2m48s |
  | Browser and accessibility (webkit) | 2m1s | 2m39s |

- **Repository:** before deleting anything, every commit was confirmed in `main`. Then:
  - `story/2-2-v2-publish-visible` was deleted locally and on GitHub;
  - the local `closure/3-1-sp-a3-done` was deleted;
  - local `main` was synchronized with `origin/main`.
- **Preserved:** the reduced-scope verdict and its limitations. `gate_status` stays `pending`, NFR-PUB-1 is not met, and removal safety and the AD-10 and AD-11 host behaviour are not verified.

## Owner Learning Summary (AI-generated learning material)

1. **What was built.** A disposable `site-sync`-shaped harness in `evidence/v2-harness/`:
   - the `v2-scheduler` tick raises the desired version and dispatches;
   - `v2-sync` runs Decide, Build (static export plus the four Verify gates) and Deploy (pre-promotion check, wrangler Direct Upload, observation);
   - `v2-ops` handles one-off operations;
   - `collect` and `analyze` turn the jobs API and observation artifacts into a ledger and percentiles.

   It ran in a private scratch repository against a temporary Pages project.
2. **How it works.**
   - T0 is taken just before the dispatch call.
   - Decide reads the production version from the Pages deployment metadata, using a read-only token.
   - Deploy re-checks the version and ancestry right before promotion.
   - T_visible is the first poll that shows the new `version.json` and the changed page on production.
3. **Why this way.**
   - Unattended, spread-out runs show the delays of real hosted runners.
   - The arming variable and the stop rules keep the cost bounded.
   - Separate deploy and observe tokens keep the credential scope narrow.
4. **What to remember.**
   - About two thirds of the 136 s median is GitHub orchestration and tool setup: three jobs, `setup-node` three times, the Chromium and wrangler installs. The export, the gates, the upload and Cloudflare's promotion are fast.
   - GitHub cron fired 11 of 34 slots, 30–177 min late. Treat scheduled workflows as best effort.
   - A job re-run reuses its old inputs. The ancestry check refused it once in G2.
   - A Pages project DELETE can return 200 while a GET still finds the project; confirm the deletion later.
   - Removal by deployment still fails (V1), and Access against stale copies was never tested.
5. **Verification.**
   - Done: latency measured from outside on 11 runs; token revocation confirmed by 401; project deletion confirmed by 404 and DNS.
   - Not verified: the ordering, failure and catch-up behaviour; removal and Access; cache-disabled latency; NFR-PUB-1.
