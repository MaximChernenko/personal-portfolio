---
title: 'V2: how long does Publish→visible take, and do ordering, failure and removal behave as designed?'
type: 'chore'
ticket: '2'
created: '2026-12-04'
status: 'ready-for-dev'
baseline_revision: '044d575a36455392d0d80054ea7f66c419549f01'
route: 'full'
route_source: 'auto'
risk: 'high'
review: ''
review_source: ''
lenses_ran: []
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
- [ ] Branch `story/2-2-v2-publish-visible` from `main`, carrying the uncommitted CI closure and refinement files. They are committed first, as separate docs commits, only when the Owner asks.
- [ ] `evidence/v2-harness/config.json`: pinned versions, cron, caps, scenario reserve, success timeout. Every script reads it.
- [ ] `evidence/v2-harness/scripts/generate.mjs`: deterministic export (10 Projects, both locales, a per-version content change on one fixed page), Owner-only data kept outside the export, media, `version.json`, `--omit <slug>`, `--force-fail scan`.
- [ ] `evidence/v2-harness/scripts/gates/{schema,a11y,links,scan}.mjs`: the four Verify gates. a11y runs axe through Playwright Chromium on 5 pages (`/en/`, `/uk/`, one Project per locale, `/en/404.html`); the others check the static `out/`. Each prints its own duration.
- [ ] `evidence/v2-harness/lib/{stats,guard,check}.mjs` + `test/*.test.mjs` (`node:test`):
  - nearest-rank p50/p95 and the median CI by order statistics for any n;
  - the calendar rule;
  - stop conditions, including budget, reserve and the cache-off estimate; the overlap guard;
  - the pre-promotion decision: version ≤ ours, commit ancestor-or-equal, unreadable → not-confirmed.
- [ ] `evidence/v2-harness/scripts/{host,observe,scheduler,collect,analyze,watch,mark,redact-check,local-run}.mjs` and `scripts/snapshot.sh`, as Design Notes describe.
- [ ] `evidence/v2-harness/workflows/v2-{sync,scheduler,ops,catchup}.yml` and `README.md`: disposable, a runbook, and the Owner steps.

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
