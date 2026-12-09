# V2 harness: Publish→visible, ordering, failure and removal (disposable)

Spike code for ticket 2 (V2). Plan: `../../tickets/spike-v2-how-long-does-publish-visible-take-and-do-ordering-failu-plan.md`. The ticket's Approach, Rules and ACs 1–6 are binding. This harness is a spike: it is never the production publishing pipeline, and it is handed to epic 9 (9.13 reuses the scenario scripts) as input, not merged as product code.

**Status: Phase A built (local, no accounts). Nothing provisioned, nothing measured. Gate: not run, pending.**

## Layout

| Path | What |
|---|---|
| `config.json` | Pinned versions, snapshot commit, cron, caps, calendar rule, reserve, success timeout. Every script reads it. |
| `lib/stats.mjs` | Nearest-rank p50/p95; distribution-free median interval (order statistics) for any n. |
| `lib/guard.mjs` | Calendar rule, overlap guard, stop conditions (completion, 35 attempts, calendar cap, budget with reserve and cache-off estimate), G2 projection, scenario gate. |
| `lib/check.mjs` | Production identity from `canonical_deployment` metadata; Decide; the pre-promotion check (version ≤ ours, commit ancestor-or-equal, unreadable → not-confirmed). |
| `scripts/generate.mjs` | Deterministic export (10 Projects × 2 Locales, per-version change on `/en/work/v2-synthetic-01/`), Owner-only terms kept outside the export, `--omit`, `--force-fail scan`; `finalize` adds `media/<slug>.png` and `version.json`. |
| `scripts/gates/{schema,a11y,links,scan}.mjs` | The four AD-12 Verify gates, each printing its own duration (setup included). |
| `scripts/local-run.mjs` | Phase A local pipeline: generate → `build:export` → finalize → 4 gates. No upload step exists. |
| `scripts/host.mjs` | Cloudflare Pages driver for the workflows: `decide`, `deploy`, `list`, `check-readonly`, `rollback`, `delete-superseded`, `delete-project`, `verify-revoked`. Prints placeholders only. |
| `scripts/observe.mjs` | `poll` (Deploy job: T_visible), `targets`, `probe` (removal/warm-up observer on the Mac and a runner). |
| `scripts/scheduler.mjs` | The tick (overlap guard → collect → guard → raise → T0 → dispatch; self-stop) and `raise` (no dispatch). |
| `scripts/collect.mjs` | Attempt outcomes (observation artifacts, jobs-API step times, `distorted` flag) and billed minutes (every job, rounded up) into the ledger. |
| `scripts/analyze.mjs` | Evidence numbers from the ledger (`report`) and the G2 budget `projection`. |
| `scripts/watch.mjs` | Mac cross-check of T_visible for 3 runs, with the local clock offset. |
| `scripts/mark.mjs` | Timestamps the Owner's Access rule save and lift. |
| `scripts/redact-check.mjs` | Redaction check (AD-22) over the harness and the evidence record. |
| `scripts/snapshot.sh` | Builds the scratch-repository tree (pinned snapshot, no `_bmad*`, only the three v2 workflows). Never pushes. |
| `workflows/v2-sync.yml` | Decide (observe token) → Build + 4 gates (no secret) → Deploy with check + observe (deploy token). `concurrency: v2-prod`, never cancelled; `own_group` gives a run its own group. |
| `workflows/v2-scheduler.yml` | Cron `23 */3 * * *`, `concurrency: v2-scheduler`; `contents: write`, `actions: write`; no Cloudflare secret. |
| `workflows/v2-ops.yml` | Dry-run checks, scenarios, removal and cleanup actions, each job with only its own credential. |
| `workflows/v2-catchup.yml` | Lost-dispatch scenario only (cron `3-58/5`); committed for it and removed right after. Not in the snapshot. |
| `.state/`, `.work/` | Gitignored: identifiers, downloaded ledgers and artifacts, generated exports. Never committed. |

## Phase A (local, no accounts)

Run from the repository root with Node 26.13.0 and pnpm 12.18.0 (`.nvmrc`):

```sh
H=_bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/v2-harness
node --test $H/test/
pnpm build:contracts && node $H/scripts/local-run.mjs
node $H/scripts/local-run.mjs --force-fail scan      # must exit non-zero at the scan gate
actionlint $H/workflows/*.yml
bash $H/scripts/snapshot.sh --dry-run
node $H/scripts/redact-check.mjs && gitleaks dir $H
```

`local-run.mjs` moves the product's fixture build in `apps/site/out` aside and restores it afterwards, so the Playwright suite still serves the fixture site.

## Credential isolation

| Job | Cloudflare credential | `GITHUB_TOKEN` |
|---|---|---|
| v2-sync `decide` | observe token | `contents: read` (state branch) |
| v2-sync `build` | none | `contents: read` |
| v2-sync `deploy` | deploy token | `contents: read` (compare API for ancestry) |
| v2-scheduler `tick` | none | `contents: write`, `actions: write` |
| v2-ops `list`, `check-readonly` | observe token | `contents: read` |
| v2-ops `rollback`, `delete-superseded`, `delete-project` | deploy token | `contents: read` |
| v2-ops `verify-revoked` | both (after revocation; must be refused) | `contents: read` |
| v2-ops `raise` | none | `contents: write` |
| v2-ops `observe` | none (public URLs from a `list` artifact) | `contents: read`, `actions: read` |
| v2-ops `disable-scheduler`, v2-catchup | none | `actions: write` |

Every workflow has `permissions: {}` at workflow level. `CF_ACCOUNT_ID` and `CF_PAGES_PROJECT` are identifiers, not credentials; they are still secrets, so GitHub masks them in logs.

## Runbook (Phases B–G): each external step waits for its gate

Owner steps stay with the Owner (ticket "Human part"). Claude pushes to the scratch repository only after the Owner explicitly authorizes that push. Token values never pass through Claude.

1. **G1, authorization (Owner).** Authorize provisioning. Claude records the Actions quota, the $0 Actions budget and the $0 Cloudflare position, each confirmed by the Owner.
2. **Scratch repository (Owner).** Create a private repository; Actions → Workflow permissions: "read", PR approval off. Then authorize the push.
   - Claude: `bash scripts/snapshot.sh --out <scratchpad dir>`; after authorization, `git -C <dir> push <remote> main state`.
3. **Pages project (Owner).** Dashboard: Direct Upload project, production branch `main`, "Restrict previews" on.
4. **Tokens (Owner).** Two account-scoped tokens, expiring no later than creation + 16 days: `v2-deploy` (Pages Edit), `v2-observe` (Pages Metadata Read; Pages Read only if the dry run shows it is needed).
5. **Secrets (Owner).** `CF_ACCOUNT_ID`, `CF_PAGES_PROJECT`, `CF_DEPLOY_TOKEN`, `CF_OBSERVE_TOKEN` as repository secrets.
   - Claude writes `.state/redact-terms.json` (gitignored): the project name, the account id if the Owner shares it for redaction, the scratch repository name and owner login. It is only ever read by `redact-check.mjs`.
6. **G2, dry runs (≤ 3 manual `v2-sync` runs, one with `dep_cache=off`, and 1 manual tick; ≤ 40 min).** `v2-ops check-readonly` and `list` first. Record each empirical check:
   - read-only token refused on a write (`check-readonly` passes only on exactly 403; any other status stops the dry run and goes to the Owner);
   - Metadata Read can read the project and `canonical_deployment`;
   - a production-branch deploy promotes immediately (`deploy.json` `promotedImmediately`);
   - the dispatch return field is the run id: the manual tick's ledger `attempt` record must show `runIdSource: return_run_details.workflow_run_id`. If it does not, the schedule is not enabled at G3 until the harness is fixed;
   - whether a job re-run reuses inputs and the artifact (re-run the dry run's deploy job once);
   - the workflow can self-disable: checked at the first real stop; if refused, the tick stays a no-op and the Owner disables it;
   - the deployments list paginates as `host.mjs` assumes (`result_info.total_pages`);
   - Access on production per-deployment URLs (during removal).
   Then recalibrate: `node scripts/analyze.mjs projection --cumulative <dry-run minutes> --per-attempt-on <m> --per-attempt-off <m> --reserve <re-estimated>`. Write the measured values into `config.json` (`budget.measured*`, `reserve.measuredMinutes`) and re-push only with the Owner's authorization. If the projection does not fit, report the options to the Owner at G3 and do not enable the schedule. Nothing is raised automatically.
7. **G3 (Owner).** Approve enabling the schedule; set `config.json` `calendar.stopDate` to first tick + 14 days before enabling, then arm it: repository variable `V2_SCHEDULE_ARMED` = `true`. Until then every scheduled run of `v2-scheduler` is skipped (0 billed minutes, no ledger record, no calendar start); the G2 manual tick runs unarmed. The first scheduled tick starts the calendar cap. During the window, the Owner runs `node scripts/watch.mjs --label <attempt>` for 3 runs (from about the tick time, 20 min each). No manual `v2-sync` run or tick while the schedule is enabled.
8. **G4, attended session (about 3 h, scheduler already stopped).** Each scenario runs only if `scenarioAllowed` keeps the pending scenarios and cleanup funded. After the window stops, no tick collects minutes any more, so before each scenario:
   - copy the state branch's `ledger.jsonl` to `.state/ledger.jsonl` (once, at the start of the session);
   - run `node scripts/collect.mjs --state-dir .state --repo <scratch owner/name>` to add the minutes of every run since;
   - run `node scripts/analyze.mjs scenario-gate --ledger .state/ledger.jsonl --cost <scenario min> --pending <pending scenarios min> --cleanup <cleanup min>`; exit 1 means skip the scenario (cleanup has priority).

   Suggested order:
   1. Duplicate: `v2-ops raise`, then dispatch `v2-sync` twice; the second run's Decide reports in sync.
   2. Forced failure: `v2-ops raise`, dispatch `v2-sync force_fail=scan`; the scan step fails, nothing is uploaded, `version.json` still serves the old version (`observe.mjs probe` once).
   3. Delayed: `v2-ops raise` (N), dispatch A with `own_group=true hold_seconds=600`. As soon as A's Decide job has completed (A has read N), `v2-ops raise` (N+1) and dispatch B, so B builds in parallel with A and promotes before A's hold ends; A's check then refuses. If B has not promoted when A's check runs, the run is recorded as inconclusive (harness timing), not as a host result. This scenario's cost is re-estimated at G2 (the 600 s hold alone bills 10 minutes on A's Deploy job).
   4. Old-run re-run: `gh run rerun <older run id> --job <its deploy job id>` within the artifact's 1-day retention; the check refuses (production > ours).
   5. Invalid token: dispatch `v2-sync observe_mode=invalid`; Decide reports "Not confirmed", Build and Deploy are skipped.
   6. Rollback: `v2-ops rollback`; the log states whether the metadata names the rolled-back version; then dispatch `v2-sync` to restore N.
   7. Lost dispatch: `v2-ops raise` without dispatch; commit `workflows/v2-catchup.yml` to `.github/workflows/` (Owner-authorized push); record the schedule delay and the catch-up; remove the file right after.
9. **Removal (G4).**
   1. Warm the cache: `v2-ops list`, then `observe.mjs targets` on the Mac from the downloaded list, and probe the removed Project's page and media until `cf-cache-status: HIT`, from the Mac and from `v2-ops observe` (≤ 10 min). For the "static assets" output type, add one hashed `/_next/static/…` path, copied from the served `/en/` HTML, to `observe_paths` and to the Mac probe's `--paths`. Redirects are recorded only as a class (`access`, `same-host`, `external`), never as a URL.
   2. Publish without the Project: `v2-ops raise omit=v2-synthetic-10`, dispatch `v2-sync`.
   3. Record stale copies with and without a cache-buster (both observers).
   4. `v2-ops delete-superseded`; each deletion is confirmed by a GET 404.
   5. The Owner saves the Access path rule; run `node scripts/mark.mjs access-save` at that moment; both observers poll every 2 s. Then the lift, the same way (`access-lift`).
   6. Classify each URL per ticket AC 4 (blocked by Access, deployment deleted, stale cached response, out of reach) and record headers per output type (HTML, `version.json`, static assets, media). No cache policy is configured (9.11). Access is never reported as a purge.
10. **Cleanup.** `v2-ops disable-scheduler` first; then `v2-ops delete-project` unless the Owner keeps it. The Owner revokes both tokens; `v2-ops verify-revoked` must show 401 for both. Run `node scripts/collect.mjs --state-dir .state --repo <scratch owner/name>` once more for the final billed total (before the repository is deleted). The Owner then deletes the scratch repository and the Access path application.

## Evidence

`../v2-publish-visible.md` is written after cleanup from `analyze.mjs report` (ledger downloaded to `.state/`), the observers' outputs and the ops logs, with a proposed verdict and an empty Owner verdict. Run `redact-check.mjs` and `gitleaks dir` on it before it is committed. Every attempt is kept: failures, skipped ticks, dropped triggers, unrecorded ticks and distorted attempts are reported, never retried or replaced silently. The runner image version is in every deploy record (also for refused, not-confirmed and deploy-failed runs); for runs that stop before Deploy, every job's image version is in its "Set up job" log.

## Assumptions to confirm during the dry runs

- `return_run_details=true` on the dispatch endpoint returns `workflow_run_id`. The G2 manual tick must show `runIdSource: return_run_details.workflow_run_id`; if it does not, the schedule is not enabled at G3 until the harness is fixed.
- GitHub keeps at most one pending run per concurrency group (a newer pending run replaces it). The scenarios never queue more than one run behind a running one.
- Revoked Cloudflare tokens answer `/user/tokens/verify` with 401; all statuses are recorded either way.
- Wrangler 4.171.0 deploys to classic Pages; a delegation to Workers aborts the deploy, as in V1.
- The catch-up workflow dispatches `v2-sync` rather than calling it with `workflow_call` (still supported by `v2-sync.yml`): no Cloudflare secret in the catch-up job, and every catch-up is an ordinary `v2-sync` run under the `v2-prod` group.
