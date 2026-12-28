---
title: 'Production environment'
type: 'feature'
ticket: '1'
created: '2026-12-26'
status: 'done'
baseline_revision: '9c0df136395844a62972a2cfff03a6f8dc3f3243'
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

**Problem:** Only staging exists. Launch needs production on a real domain, and after Launch production is to be the only permanent cloud environment.

**Approach:** Build production in its final form from the first day: its own registry, pipeline path, credentials and backups, with nothing that needs staging. Staging stays beside it until production is verified, then a separate story deletes it. CI takes over staging's part of the proof by running the exact release image before it can be approved.

## Boundaries & Constraints

**Final approval: Owner, 2026-12-26**, with the updated roadmap and the two transition and approval rules below. It covers Part A. Provisioning, the domain purchase, external configuration, the ruleset's activation and every production release each need the Owner's separate approval; so do commit, push, PR and merge (CLAUDE.md).

**Owner decisions, 2026-12-26:**
- Production is the only permanent environment after Launch. Staging is removed in Story 19.4, before the sign-off 20.2, and nothing is deleted without the Owner's approval of an inventory.
- Existing Google Cloud, Neon, Cloudflare, GitHub and monitoring accounts are reused. The separate backup account stays. No new account.
- Updates go: local development, PR, CI, merge, approved production deployment.
- Domain: the Owner has named a candidate, subject to availability, renewal price and their final confirmation. It blocks no code. This repository is public, so the name stays out of it until the domain is bought.
- Production may be public before Launch with `noindex`, which is an indexing directive and never access control: nothing confidential is published on the strength of it.
- Neon Free; the CMS stays on its `run.app` address; a one-year GitHub token for this repository with Actions read and write only, with documented rotation and an expiry reminder.
- Recovery never depends on a provider feature we have not verified.
- Approved CI changes: the image check, the production jobs, and a ruleset on `main` that works for one person.

**Always:**
- Production has no runtime, deployment, registry, credential or backup dependency on staging. During the transition, staging may depend on production.
- One approval covers migrate and deploy of one image digest. A Publish needs no approval and never deploys code that production has not approved.
- Staging keeps deploying from its own registry until production's registry, settings and permissions exist and are checked. Merging Part A changes neither the registry nor staging's settings, and the switch can be undone by restoring the repository variables.
- A production release needs the Owner's explicit approval. The CMS dispatch token cannot give it, skip it or get a different commit released, by a dispatch or by a re-run.
- A credential usable without approval can change the public site or add an image, never the API or the database.
- The Owner runs every cloud, DNS and purchase step. Secrets are typed only at hidden prompts.

**Never:** a value for `SITE_INDEXABLE` in a workflow or script (20.2 sets it); real NDA-sensitive content before 19.3 passes; deleting anything of staging in this story; a load balancer, Terraform, a second pipeline or runbook; browser tests in CI.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Release | `main` green, image checked, approved | That digest is migrated and deployed, then site, then smoke | A failure stops the chain; the old revision and site keep serving |
| Broken image | It does not migrate, start or pass smoke in CI | Not pushed, so nothing to approve | The run fails |
| Staging broken or gone | Any staging job fails or is removed | The production release is unaffected | None |
| Not enabled yet | `PRODUCTION_ENABLED` is not `true` | Production jobs skipped, run green | None |
| Dispatch token misused | It dispatches, re-runs or tries to approve | At most the approved commit's site is built again | GitHub refuses the approval; `ci.yml` cannot be dispatched; an older commit is refused |
| Registry not ready | Repository variables still name staging's registry | Staging builds, pushes and deploys as today | None |
| Late approval | `main` has moved on | Nothing migrated or deployed, with a notice | Approve the newest run |
| Publish while `main` is ahead | Production API at commit A, `main` at B | The site is built from A | A commit that is not on `main` is refused |
| `SITE_INDEXABLE` absent | Any production build | `noindex` everywhere, empty sitemap | A production root without `noindex` fails the run |

</frozen-after-approval>

## Code Map

- `.github/workflows/ci.yml` -- `staging-image` to `staging-smoke`. Reuse the head-of-main check, deploy-by-digest and serving-revision check. The image job reads repository variables; the staging jobs read the same names, which their GitHub environment can override.
- `.github/workflows/deploy-site.yml` -- fixed to staging: environments, concurrency group, `pages.dev` origin patterns, `--environment staging`; builds `$GITHUB_SHA`. The zone purge exists and waits for `CLOUDFLARE_ZONE_ID`.
- `packages/contracts/src/project-render-model.ts` `exportSchema.commit` -- the commit the API runs; pins the site build.
- `apps/api/src/adapters/github.ts` `dispatch()` -- sends `{ref: "main"}`; runs are read by id.
- `tooling/staging/provision.sh`, `tooling/site-release/provision.sh` -- every resource name is a constant.
- `tooling/backup/recipient.txt` -- the public key, built into the job's image.
- `docs/operations.md` "Rehearsal" -- throwaway PostgreSQL with the real roles; the model for the image check.
- `tooling/site-release/{release,seo}.mjs`, `tooling/staging-smoke.mjs` -- already fit production. Do not change.
- `tooling/{deploy-site-wiring,ci-workflow-wiring}.test.mjs`, `tooling/staging/provision.test.mjs` -- pin all of the above.

## Tasks & Acceptance

**Part A: code, one PR, no cloud change**
- [x] `apps/api/src/production.ts`, `adapters/github.ts` (+tests) -- required `DEPLOY_ENVIRONMENT` (`staging` or `production`), sent as the dispatch input.
- [x] `.github/workflows/deploy-site.yml` -- input `environment` choosing environments, group, origin rule and release flag. Read the export first, check that its commit is on `main`, build that commit. Production only: pass `vars.SITE_INDEXABLE`; check that `pages.dev` is refused and that the served HTML equals the release.
- [x] `.github/workflows/ci.yml` -- `staging-image` becomes `release-image`: before any credential exists, run the built image against a throwaway PostgreSQL 18 with the real roles (migrate, start, smoke); list the migrations new since the last production release in the summary. Add `production-release` (one job, one approval), `deploy-site-production` and `production-smoke`, which need `release-image` and never a staging job. `ci.yml` keeps `push` and `pull_request` as its only triggers, and the head-of-main check runs again after the approval.
- [x] `tooling/staging/provision.sh`, `tooling/site-release/provision.sh` (+tests) -- `PROVISION_ENVIRONMENT` required, no default; the files stay where they are, because applied migrations name the path. Production adds: the reviewer; no Editor role for the default compute account; custom domain, `www` redirect, purge-only token, zone settings with a read-back; Access on the whole `pages.dev` host and on `/version.json`; a Cloud Monitoring uptime check with an e-mail alert.
- [x] Wiring tests -- the matrix above, no path from a production job to a staging name, `ci.yml` has no dispatch trigger, only `production-release` reaches the `production` environment, and no value for `SITE_INDEXABLE`.
- [x] `tooling/staging/provision.sh` step `ruleset` -- on `main`: a pull request with 0 required approvals, the six checks that run on every PR (Change scope, Checks, Integration, Secret scan, Dependency audit and public bundle, Tokens), no force push, no deletion, nobody on the bypass list. A branch need not be up to date, because `main` runs every check again before a release.
- [x] `docs/operations.md`, `README.md`, AD-10, AD-20 to AD-23, `docs/staging-checklist.md`, `docs/contribution-log.md` -- in place.

**Part B: the Owner, after Part A is merged and staging is green**
- [x] First everything that needs no domain; then, once the Owner has confirmed it, the domain and the Cloudflare step.
- [x] By hand: Google Cloud project under the existing billing account; Neon project; R2 bucket in the backup account with lock and lifecycle rules, and a token for that bucket only; new age key; second Healthchecks check; dispatch token.
- [x] Production's key in `recipient.txt` by PR. Staging's moves to `recipient.staging.txt` until 19.4: `provision.sh backup` takes the environment's own key and refuses when both files hold the same one (Owner, 2026-12-26, instead of a rule never to provision staging's job again).
- [x] `provision.sh` for production in the runbook's order; $5 spend cap. `SITE_SCAN_DENYLIST` waits for the first NDA-sensitive content, which may not come before 19.3: only the Owner knows the names (`docs/staging-checklist.md`).
- [x] Switch the registry, in this order, with `PRODUCTION_ENABLED` still unset:
  1. Copy the current `GCP_*` repository variables into the `staging` GitHub environment. A `main` run still deploys staging as before.
  2. Create production's registry and push identity. Give staging's pull and deploy accounts and its Cloud Run service agent read access, and read the grants back.
  3. Point the repository variables at production. The next `main` run pushes there and deploys staging from there.
  4. If it fails, restore the variables. Staging's running revision is not affected, and its old registry stays until 19.4.
- [x] Note the dispatch token's expiry date in the runbook's inventory and set a calendar reminder 30 days before it. The Access tokens expire after a year too: rotate them on the same day.
- [x] `provision.sh ruleset`. In the `production` environment, turn off the administrators' bypass; the Owner may approve their own run.
- [x] Set `PRODUCTION_ENABLED=true`; run `main`; approve; then `owner create`, which needs the tables the first release makes.

**Part C: verification, recorded in a docs PR**

**Acceptance Criteria:**
- Given an approved run, then production serves exactly the digest CI checked, and the site serves its commit on the domain; without approval nothing changes.
- Given the merge of Part A alone, then staging deploys from its own registry as before; given the switch, then the next run deploys staging from production's registry; given restored variables, then staging deploys from its own again.
- Given the production dispatch token, when it is used to approve a waiting release, then GitHub refuses. When it re-runs a finished release, then nothing deploys without a new approval. GitHub does not document the second case: it is tested before `PRODUCTION_ENABLED` stays on, and if a re-run does not ask again, the release job has to refuse re-runs itself.
- Given a Publish on production, when `main` is ahead, then only the content changes and staging is untouched.
- Given production without `SITE_INDEXABLE`, then every page on the domain answers with `noindex`, the sitemap is empty, and the `pages.dev` addresses are refused.
- Given production's settings, secrets and permissions, when they are listed, then none names a staging resource; and no staging credential works on production, except the one recorded in Design Notes.
- Given a forced failure, then the uptime alert e-mails the Owner, and it never calls the API.
- Given production's first backup, then `backup.complete` is logged, the lock test answers 409, 409 and 403, and a rehearsal restores it with the new key.
- Given a pull request with a failing check, then it cannot be merged; with all checks green, the Owner merges it alone; a direct or forced push to `main` is refused.
- Given a release with migrations, when its pre-release backup is taken on demand, then that backup restores in a rehearsal.

## Implementation Notes

**Part A complete, 2026-12-26.** Approved by the Owner, merged as `1fe401c` (PR #83), `main` run 51999830928 green on attempt 1, and verified on staging, a Publish included (`docs/staging-checklist.md`, "Image check and unchanged staging delivery").

**Parts B and C complete, 2026-12-27.** Every step of Part B had its own approval; the steps are recorded below.

**Part B, step 1, Google Cloud: complete, 2026-12-26.** The project is `personal-portfolio-prod-4827`, because the ID `personal-portfolio-production` belongs to someone else. `provision.sh gcp` ran, and its registry, accounts, permissions, sign-in rule, placeholder service and budget alert were read back. Its first run stopped at the registry, while Google was still activating the new project's permissions; the second one finished. The Owner set the $5 monthly spend cap, `portfolio-production-cloud-run-cap`: read back as configured, for this project and Cloud Run only. Its enforcement is untested. Staging's settings were the same before and after.

**Part B, step 2, Neon: complete, 2026-12-26.** Neon project `personal-portfolio-production` (PostgreSQL 18.7, `aws-eu-central-1`, Free). Before anything changed, its host was compared with staging's and the database was found empty of our roles. The Owner ran `neon`, `admin-role` and `backup-role`, the last two earlier than the runbook lists them, to finish Neon at once. Read back: four plain login roles without memberships; `portfolio` owned by the migrator, without tables; the API's, the admin's and the backup's stored credentials each sign in, and each secret has its one intended reader. The GitHub environment `production` deploys from `main` only and waits for the Owner; it holds the migrator's credential, which only the first release can prove. The administrators' bypass was still on, until step 3. Staging's settings and secret versions are unchanged.

**Part B, step 3, the API's settings: complete, 2026-12-26.** `probe` measured one proxy hop, as on staging, and deleted its service. `github` set the environment's variables, `auth` generated the auth secret, and `media` created the private bucket; its first run stopped because Google had not registered the new role yet, and the second finished. The Owner created the dispatch token (this repository, Actions read and write, expires 2027-12-25), stored it with `publish`, and turned off the administrators' bypass, which stayed off after `github` sent the approval rules again. Read back: each secret has its intended readers, the bucket refuses anonymous access, and GitHub refuses the token for secrets, webhooks and administration. Whether the token can approve a release is tested with the first one. The Access pair is empty until the Cloudflare step. The runbook's cost was too low by the stored secrets and is corrected. Staging is unchanged.

**Part B, step 4, preparing the backups: complete, 2026-12-27.** Production's public key is in `recipient.txt`. The Owner created the key pair and reports: the private key is in the password manager and in one offline copy, and both gave the same public key; the bucket `portfolio-backup-production` in the existing backup account (EU jurisdiction, Standard, no public access) with the locks `dumps` and `images` and the lifecycle rule `dumps-90`; the monitor's check, 12 hours with 3 hours of grace, not used yet. These settings are Owner-reported; the lock is proven later, with the job's own token. On the Owner's request the script, not a rule, keeps the keys apart: staging's is in `recipient.staging.txt` until 19.4. Checked: both images built, each with its own key; the local backup rehearsal passes; staging's job and schedule are untouched. The R2 token, the monitor's address and the job itself come after the first release, because the job needs its tables.

**Part B, step 5: complete, 2026-12-27.** Steps 1 to 4 merged as `8588ab5` (PR #84); `main` run 52018355376 green on attempt 1, staging deployed from its own registry, production's jobs skipped.

**Part B, step 6, the registry switch: done, 2026-12-27, with one check open:** the first scheduled staging backup after it, due at 02:17 UTC. The job and its schedule are unchanged. Production's registry now receives the images and staging deploys from it. Every state was proven by running the newest `main` run again instead of merging something: a repeated run reads the current variables. The way back was tried too. Results: `docs/staging-checklist.md`, "Registry switch".

**Part B, step 7, the rules of `main`: active since 2026-12-27.** `provision.sh ruleset` created the ruleset and read it back: 0 approvals, the six checks from GitHub Actions only, no force push, no deletion, an empty bypass list, and "never" for the administrator's own bypass. On the Owner's decision nothing was pushed to `main` as a test. Results: `docs/staging-checklist.md`, "Rules of `main`". GitHub added a setting that the script does not send, `require_extra_approval_for_unattributed_changes: true`; we found no GitHub documentation for it. It is stricter, not weaker, and the Owner's commits are all attributed. Should it ever ask the Owner for an approval nobody can give, the script has to send `false`. It did not ask for one on PR #86, which the Owner merged alone (`4140342`, `main` run 52029572942).

**Part B, step 8, the domain and Cloudflare: complete, 2026-12-27.** The Owner bought `maksymchernenko.com` at Cloudflare Registrar in the account that hosts the site (renews by itself, transfer lock on), created the three tokens and ran `provision.sh cloudflare`; its second run ended with Done, its own read-back of the Access rules included. Checked from outside: DNSSEC validates; the domain, `www` and plain HTTP lead to `https://maksymchernenko.com` with path and query; `/version.json` asks for the Access login; SPF and DMARC refuse mail; TLS 1.2 and 1.3 only. Without a release the domain answers 522. Both site environments deploy from `main` only and hold their secrets and variables. The project's address is `portfolio-site-production-2ua.pages.dev`, because the name without the suffix belongs to someone else; the root, `/version.json` and any deployment's address there ask for the Access login. The Owner reports Web Analytics off and the provisioning token revoked. Open until the first release: that the deploy token works, and that the domain serves the release unchanged. `SITE_INDEXABLE` exists nowhere.

**Part B, step 9, the first production release: complete, 2026-12-27.** `PRODUCTION_ENABLED` is `true`. PR #87 merged as `fee8a89`; `main` run 52036067282 waited for the Owner, who approved it. It ran 16 migrations, deployed the image that CI had checked, published the seeded Profile on `https://maksymchernenko.com` with `noindex`, and passed smoke. While it waited, GitHub refused the CMS's token a rejection of the release (403, it lacks Deployments write); approving uses the same endpoint and permission and was not tried, on the Owner's decision. Afterwards that token could start the finished release job again, but the job waited for a new approval, so the release job does not have to refuse re-runs itself.

**Part B, step 10, account, backups and monitoring: 2026-12-27.** The Owner's account exists, with a second factor. The first attempt was refused three times and left nothing behind; tried on a throwaway database, the command accepts the code of the right authenticator entry and refuses that of a look-alike, and both environments label theirs the same, so no code changed. `provision.sh backup` stopped once after making the scheduler's account and finished on the second run. The first backup, its lock, its restore, the uptime alert, a Publish while `main` was ahead and the isolation from staging are proven: `docs/staging-checklist.md`. To do before Launch: new Healthchecks addresses, because the current ones appeared in a screenshot. The rest is under "Closure".

**What only the real environment proves.** All done. The rows of `docs/staging-checklist.md` with story 19.1 hold the pass conditions and take the results.
1. Done 2026-12-26. After the merge, before any provisioning: staging still deploys from its own registry with the image check in front, production's jobs are skipped, a staging Publish reaches Live.
2. Done 2026-12-27. The registry switch and the way back.
3. Done 2026-12-27: it asks. Whether re-running a finished release asks for a new approval. Undocumented; tested before `PRODUCTION_ENABLED` stays on. If it does not ask, the release job has to refuse re-runs itself.
4. Done 2026-12-27, with a rejection: that GitHub refuses an approval by the dispatch token.
5. Done 2026-12-27: it does. Whether a run that waits for approval holds back a newer one. Undocumented; the runbook covers that case.
6. Done 2026-12-27. The first release, and going back to the previous image on Cloud Run as the runbook describes.
7. Done 2026-12-27. A Publish while `main` is ahead changes only the content.
8. Done 2026-12-27. The real Cloudflare zone: its settings, `www`, the closed `pages.dev` address, a custom domain that has no deployment yet, and that the domain serves the release unchanged.
9. Done 2026-12-27. The rules of `main`, with a docs-only pull request whose integration job is skipped.
10. Done 2026-12-27. The uptime e-mail, the first backup with its lock test and rehearsal, one Neon snapshot, and the list that shows nothing of staging in production.

Part A, 2026-12-26. Nothing was provisioned, bought, configured or switched on.

- **Image check:** `tooling/check-image.sh`. Besides migrate, start and smoke it reads one export, because no smoke check touches the database: only that shows that the API's role can read what the migrations made.
- **New migrations in the summary:** GitHub also marks a superseded run's deployment as successful, so the last real release is the newest one that names a URL, which only a finished release sets. No answer from GitHub lists every migration as unknown.
- **One run, two sites:** staging's and production's `deploy-site` run inside the same `main` run, so the artifact's name carries the environment. With one name the second upload would fail.
- **`deploy-site` dispatched without an environment means staging:** the API that runs until Part A is deployed sends none.
- **The deploy job's wrangler** comes from the released commit too, not from `main`.
- **The registry switch became three small steps** of `provision.sh`: `gcp-variables`, `share-registry`, `image-registry`. The last one refuses until the others are done, and the release refuses an image outside production's registry.
- **Provisioning guards:** a run stops when the project or the Pages project is the other environment's. Neon's address does not say whose it is, so `neon` has no such guard; the runbook warns.
- **Left to a person, because the provider documents no way:** GitHub's administrator bypass, and turning off Web Analytics' automatic setup. The scripts look and say so. `deploy-site` compares the served pages with the release on every production run.
- **`owner create` comes after the first release**, not before as first planned: it needs the tables that release makes.
- **Provisioning tests** run both scripts against stand-ins for GitHub, Google Cloud and Cloudflare (`tooling/testing/fake-providers.mjs`). They prove the scripts' logic, not the providers' answers.

- **After the Owner's review, 2026-12-26:** production's registry has no clean-up policy (an image adds about 14 MB); a `SITE_INDEXABLE` set too early stops the run at its first step, before the build; the runbook has the first release and the recovery of a failed one. The path of the first release was tried on this computer: a database with only the migrations gives an export from which a production site builds and passes every gate. That site already shows the seeded Profile.

### Owner Learning Summary (AI-generated)

- **Why CI can replace staging for the image:** the risk was "this exact image does not migrate or start". Running it on an empty database with the real roles answers that before anyone is asked to approve. What it cannot answer is how Cloudflare, Neon and GitHub really behave.
- **Why approval sits on an environment, not on a token:** the token inside the CMS can start workflows. So nothing it can start may hold a dangerous credential. The database and the API are reachable only from one job, in one environment that waits for you.
- **Why a site is built from its API's commit:** a dispatch always runs on `main`. Without the pin, pressing Publish would have released merged code you had not approved.
- **Why the approval had to be tested, not only configured:** GitHub does not document what a re-run of an approved job does. It asks again, so the CMS's token can start work but never decide. That is known now because it was tried.
- **Why a copy is not yet a backup:** three things had to be shown: that nobody holding the job's token can delete it (the lock), that it restores with the key kept offline, and that a missing one is noticed (the monitor).
- **Why a rollback is a new revision:** the old image starts again with today's settings, and the database stays as it is, because migrations only add. The site did not notice.
- **What a new cloud account teaches:** right after something is created, Google may still say that it does not exist. The scripts can be repeated safely, so waiting a minute was the whole repair, three times.

## Plan Change Log

## Review Triage Log

Quick lens, 2026-12-26. It found no broken authorization, pinning or independence guarantee.

| Finding | Verdict | Evidence | Route |
| --- | --- | --- | --- |
| The clean-up policy (5 images, 14 days) can delete the image production runs | medium | Production pushes on every `main` run and deploys only on approval, so the running image need not be among the newest; a restore or a rotation then needs a new revision of it | patch: first 20 images and 90 days; then, on the Owner's request, no clean-up policy at all, because no count or age protects the running image; the scripts refuse one; tested |
| The runbook says indexing needs no code change and tells to set the switch | medium | "Check the stable origin's exposure" fails without `noindex` on production too, after the upload and before the clean-up and the purge | patch: runbook |
| The `REVOKE TEMP` paragraph ended up under "The rules of `main`" | low | Four sections were inserted above it | patch: moved back |
| "Setting up backups": a paragraph splits the lead-in from its list | low | Read in place | patch: moved |
| Three comments still point to the README's "Staging" section | low | `ci.yml`, `Dockerfile`, `neon-admin-role.sql` | patch: comments |
| The plan has no records yet | low | They are written after the review | rejected: its fix edits this plan; written as the workflow asks |

## Design Notes

- **What replaces staging.** CI runs the real image: its migrations as the real role, its start, its smoke checks. Integration tests cover SQL, local browser tests cover the CMS, and Cloud Run moves traffic only to a revision that started. What remains unproven before production: real Cloudflare, Neon and GitHub behaviour. A failure there leaves the static site serving.
- **Migrations.** Expand-only, so the running API works before, during and after; a contracting change is a later release. The run's summary lists new migrations. If there are any, the Owner starts the backup job and approves only after `backup.complete`; that copy is restored by the rehearsed procedure. A migration that rewrites existing data is first rehearsed on a restored production backup, on the Owner's computer.
- **Neon snapshots.** Neon documents one manual snapshot on Free, without an expiry (read 2026-12-26). Not tried on our account, so it is an optional faster way back: 19.1 tries it once and records the result, and no procedure relies on it.
- **Registry.** Production owns it. During the transition staging reads from it, which needs settings and three grants, no workflow code.
- **Site build pin.** A dispatch always runs on `main`, so today a Publish would ship merged but unapproved site code. The export names the API's commit; building that commit closes the gap. The workflow file still comes from `main` and must keep working with the released commit. After an API rollback, Publishes are refused until it moves forward.
- **Accepted for the transition:** a Pages token covers every project in its account, so staging's token could replace the production site. It is held only by a job on `main`. 19.4 revokes it.
- **`version.json` stays behind Access**, so a deployment still works while the site is restricted in a takedown.
- **Zone settings that would break the site:** Email Address Obfuscation (on by default; rewrites the contact link and adds a script) and a Browser Cache TTL above our headers. Also off: Rocket Loader, analytics injection, managed `robots.txt`.
- **The API's dispatch token** has Actions read and write. Approving needs Deployments write, and changing the environment's rules needs Administration (GitHub's permission reference, read 2026-12-26). It can still start and re-run workflows, so the pipeline, not only the token, has to hold the rule.
- **Uptime:** Cloud Monitoring, in the existing Google account: a check with a keyword every 5 minutes. Healthchecks.io only waits for pings.
- **Domain, once confirmed:** Cloudflare Registrar in the existing account, served without `www`; auto-renewal, transfer lock and DNSSEC on; SPF and DMARC refuse mail in its name.

## Verification

**Commands:**
- The full gate in CLAUDE.md "Local verification" -- expected: every step passes on the final tree.
- The image check's script, locally, and once with a deliberately broken migration -- expected: pass, then fail before any push.

**Results, 2026-12-26, on the final tree (Node 26.13.0, PostgreSQL 18.6):**

- `format:check`, `lint`, `lint:motion`, `typecheck`, `tokens:check`, `check:workflows`, `audit:deps`, `check:bundle`, `build`: passed.
- `test`: 3,616 passed. `test:integration`: 793 passed. `test:build`: 15 passed.
- `test:e2e` (Chromium, accessibility included): 623 passed. No page changed; it ran because the API's configuration and the e2e environment did. The cross-engine run was not needed.
- Image check on the built image: passed, in about 6 s. It failed, as it must, with a broken migration, a migration that takes a right from the API's role, an image that does not start, and one that fails the smoke checks. Each time before a push would happen.
- The hidden prompt for the purge token was tried once in a terminal: a purge-only token is stored; a wider one, a useless one and a malformed one are refused.
- After the review's patches, only what they touched ran again: format, lint, `check:workflows`, all unit tests, the image check; the same, without the image check, after the changes from the Owner's review. The patches changed no application code.
- Not run: anything on GitHub, Google Cloud, Neon or Cloudflare.

**Results, 2026-12-27, for the pull request of Part B, steps 1 to 4 (Node 26.13.0, PostgreSQL 18.6):** the full gate passed: unit 3,623, integration 793, build 15, Chromium with accessibility 623. `tooling/backup/test-local.sh`: 91 checks passed. No page or application code changed, so no cross-engine run.

**Manual checks:**
- After Part A: a `main` run deploys staging, a staging Publish reaches Live, and the production jobs are skipped.
- After Part B: every acceptance criterion on the real environment, and the 19.1 rows of `docs/staging-checklist.md`.

## Closure (2026-12-27)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green, and the Owner's approval of every merge and of each production release. Merged as `1fe401c` (PR #83, Part A), `8588ab5` (#84), `4140342` (#86), `fee8a89` (#87), `7f92736` (#88) and `dcd825c` (#89); `main` run 52042667089 green.

- **Production runs** `dcd825c`, image `sha256:41291157…`, revision `portfolio-api-production-00005-h95`, on `https://maksymchernenko.com` with `noindex`. `PRODUCTION_ENABLED` stays `true`.
- **Two releases at once:** while run 52038353131 waited for approval, the newer run 52042667089 showed "Pending" and asked for none. The Owner approved the older one: it ended green with "Superseded", every later step skipped, production's revision unchanged. Only then did the newer one ask; the Owner approved it, and it deployed with no new migration.
- **The way back:** the previous image was started as a new revision with the runbook's command (`00004-khp`), then the current one again (`00005-h95`). The other settings, content version 2 and the published content stayed the same, the smoke checks passed each time, and the site answered 200 throughout. The site itself was not rolled back.
- **Scheduled backups, 02:17 UTC:** both environments' completed and reached the monitor. Staging's is the first after the registry switch. Production's `backup.complete` is in its 90-day log; that line of the very first run, minutes after the log was made, is only in the standard log, which keeps 30 days.
- **Accepted by the Owner:** the on-demand backup and its restore stand for the backup before a release with migrations.

**Left for later, each with its place:** new Healthchecks addresses and the names for `SITE_SCAN_DENYLIST` (`docs/staging-checklist.md`), indexing (20.2), staging's credentials and its backup key (19.4).
