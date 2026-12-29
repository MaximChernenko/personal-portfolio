---
title: 'Decommission staging'
type: 'chore'
ticket: '4'
created: '2026-12-29'
status: 'done'
baseline_revision: 'cd931486b323abc7cdd696e9d408a5fcc733ec10'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context: ['{project-root}/docs/operations.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Production is live, but staging still runs beside it, and two staging credentials reach production: its Pages token and its GitHub dispatch token. Launch is to be signed off on production alone.

**Approach:** Detach staging by PR, switch it off reversibly, prove production without it, then delete what the Owner approves, the backup bucket last. A second PR removes the transitional backup configuration and closes the story.

## Boundaries & Constraints

**Approved by the Owner, 2026-12-29**, at its full length, with branch push, both PRs, the reversible switch-off and the two temporary production settings. Merges, production releases and every deletion keep their own approvals. The follow-up of 19.3 stays open.

**Always:**
- The Owner approves each merge, each production release and, dated, the inventory. Nothing irreversible happens before the last one, and nothing outside it is deleted.
- Every cloud command names its project ID; a destructive one never relies on a local `gcloud` default (Owner, 2026-12-29).
- A credential or dependency found to be shared by staging and production stops the deletion or revocation of that resource, and is reported first (Owner, 2026-12-29).
- A production setting changed for a test is saved before, restored whatever the result, and compared afterwards.
- Both provisioning scripts keep working for `staging`. `deploy-site` keeps its `environment` input: the running production API sends it.
- Values of secrets are never printed; a check prints yes or no.

**Never:** touch a production resource beyond the two temporary test settings; touch the Access application `portfolio-withdrawn-content` or the Projects "Removal drill A" and "B"; rename files that merely have "staging" in their name; repeat launch-readiness checks; start 20.3.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Release | Push to `main`, approved | Image, production release, site, smoke; no staging job | The chain stops, the old version serves |
| Publish between merge and release | The older production API dispatches `environment: production` | Site deployed as before | None |
| Dispatch for staging, or without a name | `staging`, or empty | Nothing is built or deployed | Refused or skipped |
| Scheduled test backup fails | No `backup.complete` by the schedule | Original schedule restored, no deletion | Find the cause, repeat |

</frozen-after-approval>

## Code Map

- `.github/workflows/ci.yml` -- `staging-migrate`, `staging-deploy`, `deploy-site`, `staging-smoke` go. Production's deploy step refers to the comments of staging's: move them. Repository variables already name production's registry.
- `.github/workflows/deploy-site.yml` -- option, default, `build.if` and both configuration checks accept staging.
- `tooling/{ci-workflow,deploy-site}-wiring.test.mjs` -- `STAGING_JOBS`, the parity test and the staging rows. Keep every production assertion.
- `tooling/staging/provision.sh` `provision_backup` (1047-1059, 1093-1099), `tooling/backup/Dockerfile`, `recipient*.txt`, `provision.test.mjs` (166-170, 311-352) -- the transitional key. `staging_project()` already copes with a missing environment.
- Do not change: `DEPLOY_ENVIRONMENTS` in `apps/api`, `release.mjs`, `staging-smoke.mjs`, `share-registry`, `image-registry`, `tooling/staging/` (migrations name the path).

## Tasks & Acceptance

**A. Detach (PR 1)**
- [x] First commit: the closure of 19.2 (`cd93148`).
- [x] `ci.yml` -- remove the four jobs, keep the explanations with production's.
- [x] `deploy-site.yml` -- one option, `production`, required and without a default; nothing accepts staging.
- [x] Both wiring tests -- the matrix above; no job, option, environment or secret of a workflow names staging.
- [x] `docs/operations.md` "Deployments", `README.md` "CI and deployment", AD-20 -- the delivery as it is now.
- [x] Gate, quick review, PR. **Owner: merge.** PR #93, `e4c6802`.

**B. Switch off, reversibly (agent, after the merge, before the release)**
- [x] No run active; save the present state of each setting.
- [x] Staging: pause its schedule, API ingress `internal`, disable the provider `github-actions`. Production: remove the three staging readers from the registry `portfolio`. Read all back. **Owner: pause staging's monitor check.**

**C. Evidence (one session)**
- [x] **Owner: approve the release.** It passes, smoke included.
- [x] **Owner:** change and publish "Launch check", wait for Live, then Unpublish it with the CMS open. It stays withdrawn.
- [x] Agent, meanwhile: production's schedule becomes one date and time, at least 5 minutes ahead and 30 minutes from 02:17 and 14:17 UTC. The execution's creator is `backup-start-production`; the log has `backup.complete` and `backup.pinged`. Restore `17 2,14 * * *` and compare the whole job. **Owner: the monitor shows the ping.**
- [x] Agent: the uptime check is up; change its expected text, wait for the alert, restore, compare. **Owner: both e-mails came.**
- [x] Agent: production's settings, permissions, secrets and workflows name nothing of staging, and no secret equals staging's.

**D. Delete**
- [x] Refresh the inventory below. **Owner: dated approval.** Approved 2026-12-29, after confirming two separate Pages deploy tokens and a separate purge token.
- [x] The deletion, in its order, with a check of production's site, API and Access after steps 2 and 4.

**E. Clean up (PR 2, after D)**
- [x] The transitional key: `recipient.staging.txt`, `RECIPIENT`, the choice and comparison, their tests, the mentions.
- [x] What remains in every account; FR-42, AD-20 to AD-23, README, CLAUDE.md, runbook, checklist, `deferred-work.md`; closure of story and epic 19.
- [x] Gate, PR. **Owner: merge and release**, which also proves production's remaining tokens. The `done` lines follow as the first commit of the next story PR.

**Acceptance Criteria:**
- Given staging switched off, when the release is approved, then migration, API, site and smoke pass.
- Given staging switched off, when "Launch check" is published and then unpublished, then both runs succeed and its pages leave the served version. Old edge copies are the accepted limitation of 19.3.
- Given the temporary schedule, when its time comes, then Cloud Scheduler starts a backup that completes and pings, and afterwards the job equals the saved one.
- Given the finished deletion, then every item of the inventory is gone, everything under "Stays" is there, and the last release is green.

## Inventory (approved by the Owner and deleted, 2026-12-29)

| # | Delete, in this order | Who | Undo |
|---|---|---|---|
| 1 | GitHub: staging's dispatch token; environments `staging`, `staging-site-build`, `staging-site-deploy` | Owner; agent | New token, scripts |
| 2 | Cloudflare, site account: staging's Pages deploy token; Pages project `portfolio-site-staging`; **only then** Access applications `portfolio-site-staging` and `-version`; service tokens `deploy-site-staging-version-reader`, `api-staging-version-reader` | Owner | None; the scripts make new ones |
| 3 | Neon: staging's project, by the host that staging's backup job names (not written here, the repository is public) | Owner | None, but the backup until 5 |
| 4 | Google Cloud: project `personal-portfolio-staging` with its API, backup job, schedule, 2 registries, media bucket (0.5 MB), 10 secrets, 6 accounts and logs; then the budgets `portfolio-staging` and `portfolio-staging-cloud-run-cap`; the local `gcloud` default project is unset | Agent | 30 days, but its bucket may go much sooner |
| 5 | Backup account: locks of `portfolio-backup-staging`, its objects, the bucket, its R2 token. Then staging's monitor check. Last the age key with the public key `age14ccc0…` | Owner | None |

**Stays:** everything named production, in all accounts, `portfolio-backup-production` and the key `age1gm6s…` included; `portfolio-withdrawn-content`; the domain; the repository variables; Access's login method; the two unrelated Google projects.

## Implementation Notes

**Part A, 2026-12-29.** Implemented directly, without a subagent.
- `ci.yml` as parsed: four jobs removed, none added, every remaining job unchanged. `deploy-site.yml`: only `build.if`, the two configuration checks and the purge's branch for a site without a zone differ.
- The parity test between the two environments went with staging. The settings that only it compared are now asserted for production (found by the review).
- `staging-smoke.mjs` and its test: one comment each named the removed job. No behaviour changed.
- The steps `if: inputs.environment == 'production'` of `deploy-site` stay: always true now, and right again if a temporary environment returns.
- **Gate, 2026-12-29, all passed:** contracts, format, lint, motion lint, typecheck, 3,639 unit, 796 integration (PostgreSQL 18) and 15 build tests, builds, tokens, workflow check, dependency audit, bundle. After the review's patches: format, lint, typecheck, unit, tokens and workflow check again; the patches touch only tests, comments and documents. `test:e2e` left out, as planned.
- The runbook says that such an environment needs its jobs back from the Git history. Its provisioning and registry sections are rewritten in PR 2.


**Part B, 2026-12-29, 18:31 UTC.** Settings saved, then all four changes made and read back: schedule `PAUSED`, ingress `internal` (404 from outside), provider disabled, production's registry readable by production's accounts only. Production's service and schedule were unchanged.

**Part C, 2026-12-29.** Passed; the evidence is in `docs/staging-checklist.md`, "Production without staging". Both temporary settings equal the saved ones, field by field.
- What cannot be read back: the secrets on GitHub. That staging and production have a Pages token each is the Owner's to confirm before one is revoked.
- An inconclusive removal check that evening belongs to "Removal drill B", whose addresses 19.3 keeps closed, not to "Launch check".

**Part D, 2026-12-29.** Everything in the inventory is deleted, nothing else; the evidence is in `docs/staging-checklist.md`, "End of staging". Beyond the plan, each approved by the Owner: a redeploy of the unchanged content, because it uses all of production's Cloudflare tokens at once, and one backup by hand, because it uses production's R2 token.
- Neon refuses any unknown host with "password authentication failed", so that answer alone does not show that a project is gone. Staging's own stored login did.
- Google's project list still said `ACTIVE` after the project itself said `DELETE_REQUESTED`.
- [Rebuild site] shows only when a deployment needs it, so it is no way to start a check on a healthy site: `deploy-site` from the Actions tab is.

**Part E.** The transitional key left the code; production's public key and its running backup job are unchanged. "What exists" in `docs/operations.md` lists what remains. The gate passed on the final tree, 2026-12-29: 3,637 unit, 796 integration and 15 build tests, 91 checks of `test-local.sh`, and every other step; `test:e2e` left out, as planned. The registry section of the runbook is short now: its steps described the transition.

## Plan Change Log

## Review Triage Log

**Part A, pass 1, 2026-12-29, `quick`:** 1 medium, 5 low; no functional bug. All are patched.

| # | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|
| 1 | Some production settings lost their only test with the parity test | medium | patch | No test named `API_COMMIT_SHA`, the port, the container limits or the URL check; now asserted |
| 2 | `staging-smoke.mjs` edited although listed as unchanged | low | patch | Comment only; noted above |
| 3 | AD-20 calls the ruleset not yet active | low | patch | Active since 2026-12-27 (checklist) |
| 4 | "Switching the image registry" reads as a procedure to run | low | patch | Marked as done and not to be repeated |
| 5 | Staging's build described in the present tense | low | patch | Reworded |
| 6 | Three comments outdated or badly wrapped | low | patch | Reworded |

## Design Notes

- **Pages project before its Access applications.** The other way round, `version.json` and every deployment address would be public in between.
- **A schedule with a date** (`M H D Mo *`) fires once. If the restore were forgotten, the monitor would report it after 15 hours; the regular runs are avoided, so none is lost.
- **Who started a backup** is in the execution: the scheduler's account, or the Owner's address for a manual start.
- **Two budgets** belong to the billing account and would outlive the project.
- **Going back until D:** `share-registry`, enable the provider, resume the schedule, ingress `all`, revert PR 1.
- **Never re-run a `main` run from before PR 1** after D: GitHub would create the missing environments again, empty.
- **The Dockerfile's change** gives the backup image a new tag. The running job keeps its image, with the same key and scripts; the next `provision.sh backup` builds the new one.
- **A later temporary environment** encrypts its backups to the key in `recipient.txt`.

## Verification

**Commands:**
- PR 1 and PR 2: the full gate of CLAUDE.md on the final tree, with `pnpm test:e2e` left out: no served page, app or browser test can change -- expected: all pass
- PR 2 also `tooling/backup/test-local.sh` -- expected: pass

**Manual checks:**
- Parts B to D, each with its dated row in `docs/staging-checklist.md`

## Result (2026-12-29)

Every acceptance criterion is met on the real environment: the release, the Publish and Unpublish, the scheduled backup and the alert with staging switched off, and the deletion with production checked after it. **Closed 2026-12-29**, `done` under definition-of-done item 8, with the Owner's approval of both merges, both releases and the deletion:

- **PR #93**, merged as `e4c6802` (pinned to `aa5ceaa`), `main` run 52586465462: every job passed.
- **PR #94**, merged as `cfa0a48` (pinned to `9ba7926`), `main` run 52603870191: every job passed, no migration, API revision `portfolio-api-production-00010-x6l`. It is the first full release since staging was deleted.

**Left for later, with its place:** the end of the drill's restrictions, not before 2027-01-05 (19.3's follow-up, `docs/staging-checklist.md`). It holds nothing back.

## Owner Learning Summary (AI-generated)

- **What was done.** Staging left the workflows first, was then switched off without deleting anything, and production had to prove itself in that state. Only then was anything deleted.
- **Off before gone.** Switching off answers "does anything still need this?" while the answer can still be undone. A waiting period does not: the scheduled backup, a release and a Publish did, in under an hour.
- **Make rare events happen.** A backup every 12 hours does not have to be waited for: a schedule with one date runs the same path. What counts is who started it, and the execution records that.
- **Order protects.** The site's project went before the rules that kept its private addresses closed, and the backup went last, when nothing was left that could need it.
- **An error message is no proof.** Neon answers a deleted, an unknown and a living database alike when the password is wrong. A check needs a control: something that is known to be there, and something that is known not to be.
- **Prove what stays, not only what went.** After each round of deleted tokens, production did something that uses its own.
