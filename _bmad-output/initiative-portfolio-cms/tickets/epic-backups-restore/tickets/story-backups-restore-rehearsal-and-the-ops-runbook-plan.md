---
title: 'Story 11.7: Backups, restore rehearsal and the ops runbook'
type: 'feature'
ticket: '7'
created: '2026-12-23'
status: 'done'
baseline_revision: '385323bbd827c39ae7a09b3c46f53628fd47e5bf'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The content database and the image bucket have no independent backup, and no restore has ever been tried. Real content must not be entered until both exist.

**Approach:** Keep Neon's point-in-time restore for recent mistakes. Add a scheduled job that writes an encrypted database dump and every image it refers to into a locked Cloudflare R2 bucket. Prove both recovery paths with a timed rehearsal, and document them in `docs/operations.md`.

## Boundaries & Constraints

**Owner decisions (2026-12-23):**
- **D1** The job is a Google Cloud Run job started by Cloud Scheduler.
- **D2** It runs every 12 h. The monitor alerts after 15 h without a success. Dumps are kept 90 days and protected from deletion for the first 30.
- **D3** Neon stays on the Free plan (6 h restore window); decided again for production in 19.1.
- **D4** Backup, restore rehearsal and operations documentation are one story. The plan's length is accepted.
- **Also accepted:** a separate Cloudflare account for backups; AD-21 amended to allow the one completion marker; the marker's authenticity limit, with no signing infrastructure.

**Recovery objectives.** At most 24 h of data loss and a restore within 24 h (NFR-REL-3) are operational targets, not guarantees. Data loss is counted from the start of the last complete backup.

**A complete backup:**
- Each run writes into its own folder, `db/<UTC start time>/`. The steps are: dump; restore the dump into a temporary PostgreSQL inside the job; encrypt and upload it; upload the missing images; check that R2 holds every image the dump names; write `complete.json`; log the run id and the marker's SHA-256; send the success ping.
- `complete.json` is the completion marker, written last. It holds the format version, run id, start and end times, the last applied migration, `content_version`, the encrypted dump's name, size and SHA-256, and the image count with a SHA-256 over the sorted image names and sizes. Database values are read from the restored copy, so they describe the dump. It holds no content.
- A folder without a valid marker is an incomplete backup. The restore tool lists it as incomplete and refuses it.
- **Provenance check:** the restore tool prints the run id and the SHA-256 of the marker it found. Before a real restore, the Owner compares both with the job's log.
- Images never change and are never deleted in v1, so copying them after the dump is consistent without pausing the API.

**Retention and protection are separate rules:**

| Objects | Bucket lock (no delete, no overwrite) | Lifecycle (automatic deletion) |
|---|---|---|
| `db/`: dumps and markers | First 30 days | After 90 days |
| `media/`: images | Indefinitely, because each is uploaded once and newer dumps still need it | Never |

From day 31 to 90 a dump is still kept, but the job's token could delete it.

**Access:**
- The R2 bucket is in a Cloudflare account used only for backups, with its own login and MFA, not the account that hosts the site and not a Google sign-in.
- The job's R2 token is "Object Read & Write" on this one bucket. It cannot change the lock, the lifecycle or access to the bucket; both this and the lock are tested with the token itself.
- `portfolio_backup` can only read the database. The job's service account can only read objects in the media bucket and its own secrets. The API can reach neither the backup bucket nor its credentials.
- **Encryption:** each dump and image is encrypted with `age` to a public key kept in the repository. The Owner generates the private key; it exists only in their password manager and one independent offline copy.
- **No leaks:** plaintext exists only in the job's memory and, during a restore, on the Owner's machine, where it is deleted on exit. Logs hold step names, counts, sizes, ids, checksums and exit codes. The output of the database tools is not logged, because their errors can quote rows.
- Session, verification, rate-limit and TOTP-claim rows are left out of the dump.

**After any restore:**
- The API stays closed to traffic, and no `deploy-site` run is active, until `post-restore` has finished.
- `post-restore --deployed-version N` runs in one transaction: it deletes every session, creates a new `db_epoch`, and sets `content_version` to the larger of the restored version and N, plus 1.
- The `deploy-site` checks for version and commit order do not change. If N was too low, they refuse the build and the old site keeps serving.
- Nothing rebuilds by itself. The Owner reviews the content, then presses [Rebuild site].

**Rehearsal isolation.** The restore tool writes only to a loopback PostgreSQL and a local folder unless a separate recovery option names another target. The rehearsal gets a read-only R2 token and no credential for the staging database or media bucket. The Neon check uses a separate branch, deleted afterwards.

**Never:** a CI job or gate; a coordination service; a backup API or UI; secret values in backups, documentation, logs, the repository or a conversation; a second runbook; image delivery to the site (15.2); production setup (19.1).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Normal run | Database and bucket reachable | Dump, missing images, marker, log line with run id and marker SHA-256, then ping | — |
| Dump does not restore | Damaged or partial dump | Nothing uploaded, no marker, no ping | Non-zero exit |
| Run stops after the dump upload | Crash, timeout, image missing or upload refused | No marker, no ping; the folder counts as incomplete | Next run starts a new folder and reuses stored images |
| Ping fails | Marker written | Backup is complete and restorable | A false alert is possible; the runbook says to check the marker |
| No success for 15 h | Missed, failed or paused runs | Monitor e-mails the Owner | Runbook response |
| Delete, overwrite or bucket settings change with the job's token | Object under lock | Refused by R2 | Tested |
| Restore of an incomplete or altered backup | No marker, or a size or hash differs | Refused before anything is restored | Names the backup and the failed check |
| Restore target already has tables | Wrong host given | Refused before any write | Names the host |
| `post-restore`, restored version 45, N = 50 | — | `content_version` 51 | Safe to repeat; an invalid N is refused before any write |

</frozen-after-approval>

## Code Map

- `tooling/staging/provision.sh` -- step pattern to reuse: hidden prompts, `ensure_secret`, `ensure_service_account`, `neon_owner_connection`, `PSQL_IMAGE`; `provision_media` for bucket-scoped roles.
- `tooling/staging/neon-admin-role.sql` -- template for the backup role (create once, rotate on request, refuse a privileged role).
- `tooling/staging/neon-roles.sql` -- temporary `SET ROLE portfolio_migrator` grant; a restore needs the same.
- `apps/api/migrations/0001_baseline.sql`, `0007_owner_auth.sql` -- default privileges; grants to a role that must exist first.
- `apps/api/src/adapters/db/migrator.ts:37` -- schema `portfolio_migrations` must be in the dump, or a restored database cannot migrate.
- `apps/api/src/adapters/db/test-harness.ts:28` -- creates the test roles.
- `apps/api/src/cli/{admin,run,owner-admin}.ts` -- CLI; `revokeSessions` to reuse. `owner-admin.integration.test.ts:506` asserts the role reaches auth tables only.
- `apps/api/migrations/0006_project_publish.sql` -- trigger refuses a lower `content_version`; do not change.
- Existing `412 restored` tests already cover a changed `db_epoch`; do not duplicate.
- Image keys (AD-16): `masters/<id>-<sha256>.webp`, `variants/<id>-<sha256>/<width>.webp`; the master's SHA-256 is `media_asset.content_hash`.

## Tasks & Acceptance

**Execution:**
- [x] `apps/api/migrations/0014_backup_role.sql` -- SELECT for `portfolio_backup` on all current and future tables and sequences in both schemas; `portfolio_admin` may read `site_state` and update `db_epoch` and `content_version` only.
- [x] `apps/api/src/adapters/db/test-harness.ts` and a new integration test -- create the role; assert it can read every table and write none, so a future table cannot be missed.
- [x] `apps/api/src/cli/*` -- `post-restore` with unit and integration tests, including N below, equal to and above the restored version; update the admin-role assertion.
- [x] `tooling/backup/Dockerfile`, `backup.sh`, `recipient.txt` -- digest-pinned PostgreSQL 18 image plus `age` and `rclone`; the job. Bucket names and paths come from the environment, so 19.1 reuses it.
- [x] `tooling/backup/restore.sh` -- same image: list backups with their state, verify the marker, download, decrypt with a key the Owner supplies locally, restore, check migrations, counts, image files and master hashes, print the run id, the marker's SHA-256 and the elapsed time.
- [x] `tooling/staging/neon-backup-role.sql`, `provision.sh` steps `backup-role` and `backup` -- role, service accounts, secrets, image, job, schedule, and a log bucket that keeps the job's logs for 90 days, as long as the dumps (Google Cloud's default is 30); safe to repeat and usable on an empty Neon project.
- [x] `docs/operations.md` -- both restore paths, loss of each provider, response to an alert, configuration recovery, key loss or compromise, new secrets, cost, provisioning order.
- [x] `docs/staging-checklist.md`, AD-21, AD-22 -- evidence rows; D1 to D3; AD-21's "no backup manifests" becomes "one completion marker beside each dump, never reported to the API".

**Acceptance Criteria:**
- Given a complete backup in R2, when the Owner restores it with the offline key, then an isolated PostgreSQL holds the content and every master image matches its hash, with the elapsed time recorded against 24 h.
- Given a run stopped at any step before the marker, when backups are listed, then it is shown as incomplete, cannot be restored, and no ping was sent.
- Given a complete backup, when the Owner compares the restore tool's output with the job's log, then the run id and the marker's SHA-256 match; for an altered or added marker they do not.
- Given an empty PostgreSQL, when the role scripts and then a restore run, then all four roles have the same attributes and permissions as on staging, and the next migration run finds nothing to do.
- Given a Neon branch created from an earlier point in time, when it is checked, then its content matches that time and staging is unchanged.
- Given paused backups, when 15 h pass, then the Owner receives an e-mail.
- Given a restored database after `post-restore`, when an old editor tab saves, then it gets `412 restored`; every old session is refused; and no `deploy-site` run has started.
- Given only the runbook, when Google Cloud, Neon or Cloudflare is lost, then it says what to recreate, in which order, and which secrets to recover or reissue.

## Implementation Notes

- **Image folder per key.** Images are stored as `media/<key id>/<name>.age`, the key id being the first 16 hex digits of the public key's SHA-256. After a change of key the next run stores every image again, so a complete backup never needs two keys. The lock's `media/` prefix covers it.
- **The backup images have a registry repository of their own**, without a clean-up policy: the existing one deletes images after 14 days, and CI can write to it.
- **`--job-sha256`** makes the provenance check part of the tool: a recovery refuses a marker that differs from the job's log; `lost` is the explicit exception.
- `session_mfa` rows are left out with the sessions, whose foreign key they carry.
- `portfolio_backup` must exist before the first `main` run with `0014`, so `provision.sh backup-role` comes before the merge.
- **Neon's own entries are passed over when a dump is loaded** (found by the first staging run, 2026-12-23): default privileges of `cloud_admin`, and `SET (pg_attver=…)` on each column. The dump itself is stored unchanged. Loading goes through SQL in one transaction, written completely before the first statement runs. Anything else unknown still stops the job. `test-local.sh` imitates both.
- Added beyond the task list: `tooling/backup/test-local.sh`, the local rehearsal (Owner-run, not in CI), and `lib.sh`, shared by the two scripts.

**CI deploy permission (review finding 4; Owner approved the hardening 2026-12-23).** `gha-deploy` keeps Cloud Run Developer on `portfolio-api-staging` only; `provision.sh deploy-access` moves it, service first. Evidence that this is enough: Google's documentation asks for the role "on the Cloud Run service" for deploying and for revisions; the audit log of its 22 deployments (2026-12-10 to 12-22) shows no change but `run.services.update` on that service and `actAs` on `api-staging`; `ci.yml` uses `gcloud run` on that service only (tripwire test). Applied with the Owner's approval on 2026-12-23 and proven by a real deployment: run 51198488441, attempt 2, revision `portfolio-api-staging-00024-2kq`, site and smoke tests passed (`docs/staging-checklist.md`). Migrations use `gha-image-pull`, which holds no Cloud Run role and is unchanged. `provision.sh backup` refuses to start while a CI account or the API holds a project-wide role, and stops before the schedule when the job, its accounts, secrets or images are open to anyone else.

**Verification on the final tree (2026-12-23, Node 26.13.0, local).** `test-local.sh`: 89 checks passed in 16 s, the restore itself 1 s with 6 synthetic images. format, lint, lint:motion, typecheck, unit, integration (710), test:build, build, tokens:check, check:workflows, audit:deps, check:bundle: passed. test:e2e, Chromium: 533 passed. The review's patches changed only `tooling/` and `docs/`; `test-local.sh`, format, lint, typecheck and unit ran again after them. gitleaks: nothing found. No cloud resource was created; the only cloud change is the deploy permission above.

**Verified on staging, 2026-12-23** (evidence in `docs/staging-checklist.md`): the job, its schedule, access and log retention; three complete backups; the R2 lock and the token's limits; the monitor's DOWN and UP e-mails (with 1-minute settings, Owner decision, instead of 15 h of waiting); a Neon branch from an earlier time; the timed rehearsal with the recovery copy of the key; `post-restore` on the restored copy.

**Found only by the real run:** Neon's own entries in the dump, and the bucket's EU jurisdiction, whose endpoint differs (403 otherwise). Both failed before anything was stored or reported as a success.

**Remaining limits.** One DOWN change of the monitor sent no e-mail; the cause is unknown, a later one did. A restore into a real Neon project was only rehearsed against an imitation. The rehearsal held 3 items and 12 images; 19.2 repeats it with the full site. Peak memory in the cloud is not known (runs too short for the metric); locally 105 MiB of 1 GiB.

### Owner Learning Summary (AI-generated)

A backup is only as good as its last proven restore, so the job restores every dump before it stores it. Writing the marker last turns "did it finish?" into one yes-or-no fact. A lock that nobody can bypass also makes mistakes permanent, which is why each image is checked before it is stored and filed under its key.

## Plan Change Log

## Review Triage Log

One independent reviewer (quick lens), 2026-12-23, 11 findings.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | No recovery step migrates an older schema | high | Migrations run only in CI's `staging-migrate`; dumps live 90 days | patch: runbook "Bringing the schema up to date"; role script and migration run on a restored database in `test-local.sh` |
| 2 | A new bucket or account keeps the old bucket name or token | medium | `store_hidden` keeps an existing version; the default bucket name returns | patch: both variables in the runbook |
| 3 | A changed public key gives complete but unrestorable backups | high | An image counted as stored whatever key it was encrypted to | patch: image folder per key; tested |
| 4 | CI's deploy account can run the job with overrides | medium | `gcloud iam roles describe roles/run.developer` lists `runWithOverrides` and `sshRoot` | Owner approved the fix 2026-12-23: `provision.sh deploy-access`, tested with a fake `gcloud` |
| 5 | Google Cloud recovery stops at `admin-role` and `backup-role` | medium | Both `die` when the role exists and the secret is empty | patch: runbook names the two flags |
| 6 | The combined recovery cannot copy images | medium | The helper passed no Google token; the target was not checked first | patch: helper, early check of the media target, `--media-only` hint; tested |
| 7 | The key command needs an image not built yet | low | Setup step 1 came before any build | patch: runbook |
| 8 | `--revision-suffix=restored` works once | low | Revision names are unique per service | patch: time suffix |
| 9 | An explicit `TARGET_USER=postgres` is replaced | low | The default was applied before the comparison | patch |
| 10 | Secret inventory: who asks for the Neon owner password | low | Two more commands ask for it | patch: runbook |
| 11 | `tickets.toml` still says nightly, 26 h and "cannot delete" | low | The plan and AD-21 say otherwise | defer: Build never writes ticket files |

## Design Notes

**Recovery paths.** Mistake noticed within 6 h: Neon branch or restore. Anything older, or Neon lost: newest complete backup into a new database. Bucket lost: decrypt `media/` into a new bucket. R2 lost: live data is intact; create a new bucket and run the job.

**Configuration recovery** (the runbook holds the full table; names only, never values):

| Kind | What |
|---|---|
| Recreated by the provisioning scripts | Google Cloud service, registry, media bucket, service accounts, backup job and schedule; database and its four roles; GitHub environments and variables; Pages project and Access rules |
| Created by hand first | Google Cloud project, billing and spend cap; Neon project; backup account, bucket, lock and lifecycle; monitor check |
| Recovered by the Owner, cannot be reissued | `age` private key |
| Recovered by the Owner | Provider logins with MFA recovery codes; the repository |
| Reissued by the scripts | Database passwords; auth secret, followed by `totp enrol`; export credential and artifact key; Access service tokens |
| Reissued by hand | GitHub dispatch token, Pages deploy token, the job's R2 token, monitor ping address |

Roles come from the scripts, their table permissions from the dump. Database-level settings are not in a dump, so `neon-roles.sql` must run before a restore.

**Missed runs.** Time counts from the last complete backup:

| Time | Effect | Owner response |
|---|---|---|
| Up to 15 h | One late or failed run; within target | None |
| 15 h: e-mail | About 9 h left before the 24 h target is missed | Read the failed step in the job's log, fix it, start the job by hand, check for a new complete backup |
| Over 24 h | Target missed; only Neon's 6 h window covers newer changes | Avoid larger edits until a run completes |
| 30 days | No dump is protected from deletion any more | — |
| 90 days | No dump is left; images remain | — |

**Accepted limits.** The marker proves completeness and detects damage; it is not a signature. Someone holding the job's token could add a false backup but not replace a locked one, which the comparison with the job's log would show. If Google Cloud itself is lost, so is that log, and the comparison is not possible; the runbook says so. The backup account's administrator can lift a lock; that is also how the Owner removes an image for legal or NDA reasons.

**15.2 and 19.1.** 15.2 changes nothing in the job; it repeats the restore check with published images. 19.1 runs the same provisioning with production names and its own bucket, key and token.

## Verification

**Commands:**
- Full gate from CLAUDE.md -- expected: all pass. Playwright: `apps/api` and a migration change, so the CMS projects run too.
- `backup.sh`, `restore.sh`, `post-restore` against local PostgreSQL and local folders in place of both buckets -- expected: round trip succeeds; a damaged dump, a missing image, a run killed before the marker and an altered marker each fail as in the matrix; no row content in the logs.

**Manual checks, after merge and provisioning:**
- One real job run; delete, overwrite and a lifecycle change with the job's token refused; paused schedule triggers the e-mail; Neon branch check; timed rehearsal. Results go in `docs/staging-checklist.md`; the story is not `done` before them.

## Closure (2026-12-23)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green, and the Owner's approval of the merges, the staging results and the documented limits (2026-12-23). The last merge is **f5685c2** (PR #72).

- **PRs:** #69 (`0b556cc`, the implementation), #70 (`4d185c8`, the public key), #71 (`91d7878`, Neon's own entries), #72 (`f5685c2`, the staging results). Each was pinned to its approved head.
- **`main` run 51249488329:** green on attempt 2, staging included: nothing to migrate, API revision `portfolio-api-staging-00028-kch`, content version 12, Staging smoke 7 of 7. Attempt 1 failed in "Build regression" by chance, before any deployment: a random Next.js build id started with `-`. The defect is older than this story; its fix is the first code commit of the 15.2 branch (`deferred-work.md`).
- **Schedule:** started once through Cloud Scheduler at 04:43 UTC. `portfolio-backup-staging-pgs8f` ran as started by `backup-start-staging`, completed (12 images, none stored again) and sent its ping. The next runs are at 14:17 and 02:17 UTC.
- **All staging results** are in `docs/staging-checklist.md`; the accepted limits are under "Remaining limits" above.
