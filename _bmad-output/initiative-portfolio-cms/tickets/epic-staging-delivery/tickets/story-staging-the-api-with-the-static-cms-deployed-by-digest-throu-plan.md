---
title: 'Staging: the API, with the static CMS, deployed by digest through the main pipeline'
type: 'feature'
ticket: '1'
created: '2026-12-10'
status: 'done'
baseline_revision: '2f12ccac556bc56efa9c30a0d00be207c23cd296'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** No staging environment exists. Every later story (7.1 auth, 8.x CMS, 9.15 `deploy-site`) needs the API and its static CMS deployed and checked on staging the way production will run them (M1).

**Approach:** Owner's recommendation (2026-12-10), adopted: Google Cloud Run in Frankfurt (`europe-west3`) runs one OCI image that holds the Fastify API and the static CMS export. Neon PostgreSQL 18 runs in Frankfurt (`aws-eu-central-1`). Images live in Artifact Registry. GitHub Actions authenticates through Workload Identity Federation, with no service-account keys. On every push to `main`, after every CI check passes, the pipeline builds the image once, migrates staging expand-only as `portfolio_migrator`, deploys by digest and runs unauthenticated smoke tests.

## Boundaries & Constraints

**Always:**
- AD-15 policies stay fail-closed. The CMS files become explicit `public` GET routes, and unmatched paths keep the guard's 404.
- Config and secrets stay outside the image. Identifiers that are not secret are GitHub environment variables; the runtime `DATABASE_URL` is in Secret Manager; the migration URL is a GitHub environment secret.
- Actions are pinned by SHA. No credential is ever present while dependency code runs. The build job pushes only after `docker build`. Jobs that hold deploy or pull credentials run no repository code.
- Cloud Run settings: request-based billing, min 0, max 1, 1 vCPU, 512 MiB, timeout 30 s. A Cloud Run spend cap and a budget alert.
- *Implemented* and *verified* stay distinct. External results go to `docs/staging-checklist.md` only from real evidence.

**Never:** 9.15 (`deploy-site`, Pages, Access), production, Better Auth, backups, the CMS script CSP (8.1), a hosting spike, Terraform or other IaC, another provider, IP or header diagnostics in product code, committing, pushing.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error handling |
|---|---|---|---|
| CMS shell | `GET /` on staging | 200 HTML, HSTS, nosniff, `X-Robots-Tag: noindex, nofollow`, CSP `frame-ancestors 'none'` | — |
| Unknown path | `GET /nope`, `GET /api/nope` | 404 problem+json with the same headers | guard |
| Protected route | `GET /api/projects`, `GET /api/export` without credential | 401 | guard |
| Spoofed client IP | `X-Forwarded-For: 6.6.6.6` through Cloud Run | `request.ip` = real client | `TRUST_PROXY_HOPS` = the measured hop count |
| Failed migration | migrate exits non-zero | deploy and smoke are skipped | pipeline fails |
| Superseded run | `github.sha` is no longer the head of `main` | migrate/deploy skip with a notice | — |
| Bad CMS dir | `CMS_STATIC_DIR` set but missing, no `index.html`, an unsafe name, an unknown extension or an `api/` path | startup fails naming the variable or file | ConfigurationError |

</frozen-after-approval>

## Code Map

- `apps/api/src/adapters/http/app.ts` -- security frame. Add the security-header `onSend` hook and a `trustProxyHops` option (passed to Fastify `trustProxy`).
- `apps/api/src/adapters/http/policies.ts` -- the guard answers unmatched requests 404 and every route needs `config.policy`. Reuse; do not change.
- `apps/api/src/production.ts` -- env checks (named variable, never its value). Add `TRUST_PROXY_HOPS` (optional, 0–9, default 0) and `CMS_STATIC_DIR` (optional), and register the CMS routes.
- `apps/api/src/server.ts` -- listens on `PORT`. Add `HOST` and SIGTERM/SIGINT graceful close.
- `apps/api/src/route-policies.test.ts` -- public-route enumeration. Extend it with a CMS fixture.
- `apps/api/src/adapters/db/migrate.ts` -- migration CLI, exit 1 on failure. Run it unchanged from the image.
- `apps/cms/next.config.ts` -- add `output: "export"` and `trailingSlash: true` (as `apps/site`).
- `playwright.config.ts` -- the CMS server is `next start`, which the export breaks. Serve `apps/cms/out` statically instead, so e2e does not depend on the API (no ci-scope change).
- `.github/workflows/ci.yml`, `tooling/ci-workflow-wiring.test.mjs`, `tooling/check-workflows.mjs` -- pipeline, condition model and hardening check.
- `README.md` "API", "Database > Roles" -- these say epic 4 provisions staging roles and `REVOKE TEMP, CREATE`.

## Tasks & Acceptance

**Execution:**
- [x] `apps/api/src/adapters/http/cms-static.ts` (+test) -- load the export into memory at startup and register one public GET route per file (`/`, `dir/` for `index.html`). Content types from a closed map; `/_next/static/` immutable, everything else `no-cache`. Refuse unsafe names, unknown extensions, `api/`, and more than 50 MB.
- [x] `apps/api/src/adapters/http/security-headers.ts` (+test) -- HSTS `max-age=31536000; includeSubDomains`, nosniff, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, COOP/CORP same-origin, `X-Robots-Tag: noindex, nofollow`, CSP `base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'`. Applied to every response, 401/404 included.
- [x] `app.ts`, `production.ts`, `server.ts` (+tests) -- wiring as in the Code Map. A trust-proxy test: hops=1 makes `X-Forwarded-For: spoof, real` resolve to `real`; hops=0 ignores the header.
- [x] `apps/cms/next.config.ts`, `playwright.config.ts`, `e2e/support/static-dir.mjs` -- static export and a plain static server for the CMS e2e.
- [x] `Dockerfile`, `.dockerignore` -- multi-stage, Node 26.13 slim pinned by digest. pnpm frozen install, build contracts + CMS + API, `pnpm deploy --prod`. Runtime as `node`, `HOST=0.0.0.0`, `CMS_STATIC_DIR`. The image includes `migrations/`.
- [x] `tooling/staging-smoke.mjs` (+test) -- unauthenticated checks from the matrix plus the HTTP→HTTPS redirect. Exit 1 naming the failed check.
- [x] `.github/workflows/ci.yml` -- `staging-image` → `staging-migrate` → `staging-deploy` → `staging-smoke`, push to `main` only, after every check job. WIF per job, a job-level concurrency group, a head-of-`main` check, deploy with full flags, and verification that the serving revision's image equals the digest.
- [x] `tooling/ci-workflow-wiring.test.mjs` -- staging jobs never run on a PR; a failed migrate (or image) skips deploy and smoke; no status function overrides it.
- [x] `tooling/staging/provision.sh`, `tooling/staging/neon-roles.sql` -- reviewed, idempotent provisioning commands (APIs, Artifact Registry and its cleanup policy, service accounts, WIF, Secret Manager, the Cloud Run service, invoker, spend cap, budget) and the role SQL. The Owner or Claude runs them once the accounts exist.
- [x] `README.md` -- a "Staging" section with the topology, the provisioning order, the secret inventory table (owner, storage, rotation) and the rotation steps. Update the epic-4 pointers.
- [x] `docs/staging-checklist.md` -- record the 4.1 rows only from real evidence. *(Recorded 2026-12-10 from `main` run 48594831440 and checks against the live service.)*
- [x] `simplification-proposal-2026-12-09.md` -- the one-line closure: "merged as 2f12cca (PR #46), main CI 48369426786 green".

**Acceptance Criteria:**
- Given a push to `main`, when every check passes, then one image is built, migrated against, deployed by digest, and the smoke checks pass. (CI-verifiable wiring; external for the real run.)
- Given a failing migration, when the pipeline runs, then no deploy occurs. (CI: the wiring model plus the migrator's existing exit-code tests.)
- Given staging, when the CMS shell, a 401 and a 404 are fetched, then each carries HSTS, the security headers and noindex. (External, recorded.)
- Given a spoofed `X-Forwarded-For` through Cloud Run, the API resolves the real client IP. (External: header shape measured with a throwaway probe service, plus a unit test of the Fastify setting.)
- No secret appears in the repository, the image (`docker history`, file scan) or the CI logs.

## Design Notes

**Cost (AD-23; for the Owner's approval in the PR).** Expected: about $0/month. Staging traffic sits well inside the Cloud Run free tier, which is applied in Tier 1 dollar value, so Frankfurt, a Tier 2 region, gets about 128,571 vCPU-s, 257,142 GiB-s and 2M requests. Artifact Registry stays near its 0.5 GiB free tier with a cleanup policy that keeps the 5 most recent images and deletes only older ones past 14 days (review finding 8). Secret Manager uses 1 secret, inside its 6 free versions. Neon Free cannot bill. GitHub Actions adds about 5 minutes per `main` push.

Plausible worst case without a cap: one instance busy for the whole month costs about $84 in CPU and $4 in memory, plus $0.40 per million requests and internet egress, which abuse traffic makes unbounded. With the Cloud Run spend cap at $5 and its enforcement lag (no figure from Google; assumed up to about a day), a plausible adverse month is about $10–15. It is not a ceiling: overage before enforcement is billed, and Google's Cloud Run networking documentation says caps fully cover egress only with Direct VPC egress, which staging does not use and this story does not add. Neon's worst case is $0: when the allowance runs out, compute is suspended (SQLSTATE 53000), which costs availability, not money.

**Inactivity.** Cloud Run scales to zero; expect cold starts of about 1–3 s plus Neon wake-up of about 0.5–1 s. No deletion policy is known for Cloud Run. Neon suspends compute after 5 min. A Free-plan deletion rule for projects inactive 90 days or more appears in Neon's Azure deprecation notice; whether it applies to AWS projects is unconfirmed. Staging data is disposable until 11.7.

**Pipeline identities (least privilege).** Service accounts:
- `gha-image-push`: `artifactregistry.writer` on the repository.
- `gha-image-pull`: `artifactregistry.reader`, for the migrate job.
- `gha-deploy`: `run.developer` on the project, `iam.serviceAccountUser` on the runtime account only, and `artifactregistry.reader` on the repository (required by Cloud Run's deploy documentation).
- `api-staging`, the runtime account: `secretmanager.secretAccessor` on `staging-database-url` only.

WIF pool `github`, provider `github-actions`. Attribute condition: `assertion.repository_id == '<id>' && assertion.ref == 'refs/heads/main' && assertion.event_name == 'push'`. The pusher binds via `attribute.repository/<owner>/<repo>`; pull and deploy bind via `attribute.environment/staging`. The migrate and deploy jobs use GitHub `environment: staging`. Only the jobs that need `id-token: write` get it.

GitHub environment `staging`:
- Variables: `GCP_PROJECT_ID`, `GCP_PROJECT_NUMBER`, `GCP_REGION` (`europe-west3`), `GCP_WIF_PROVIDER`, `GCP_AR_REPOSITORY`, `CLOUD_RUN_SERVICE` (`portfolio-api-staging`), `STAGING_URL`, `EXPORT_CREDENTIAL_SHA256`. The SA emails are derived from the project ID.
- Secret: `STAGING_MIGRATION_DATABASE_URL` (Neon, direct non-pooled host, `portfolio_migrator`).

Pinned actions:
- `google-github-actions/auth@7c6bc770dae815cd3e89ee6cdf493a5fab2cc093` (v3.0.0).
- `google-github-actions/setup-gcloud@aa5489c8933f4cc7a4f7d45035b3b1440c9c10db` (v3.0.1), with an explicit gcloud `version`.

The migrate job runs `docker run` with the image's `node dist/adapters/db/migrate.js`. No checkout and no host credentials are mounted into it.

The deploy job runs `gcloud run deploy` with:
- `--image …@sha256:…`, `--service-account`, `--cpu 1 --memory 512Mi --min-instances 0 --max-instances 1 --concurrency 80 --timeout 30 --cpu-throttling`;
- `--set-env-vars API_COMMIT_SHA=${{ github.sha }},TRUST_PROXY_HOPS=<n>,EXPORT_CREDENTIAL_SHA256=…`;
- `--set-secrets DATABASE_URL=staging-database-url:latest`;
- no `--allow-unauthenticated`: the invoker binding is set once, at provisioning.

It then checks with `jq` that the serving revision's image equals the digest and carries 100 % of traffic.

**Provisioning (`tooling/staging/provision.sh`).** Create the Cloud Run service with Google's public `hello` image so that IAM and settings exist before the first CI deploy. Set the `allUsers` invoker, Artifact Registry immutable tags and a cleanup policy (keep 5, delete only older than 14 days; review finding 8), a $5 budget with alerts, and the spend cap. The spend cap is set in the console (gcloud has no flag for it; Google's Budget API also supports it). On Neon, create `portfolio_migrator` and `portfolio_api` with SQL (`NOSUPERUSER NOCREATEDB NOCREATEROLE`; roles created in the Neon console get `neon_superuser`, which the migrator refuses), then `CREATE DATABASE portfolio OWNER portfolio_migrator` and `REVOKE TEMP, CREATE ON DATABASE portfolio FROM PUBLIC`. Runtime uses the pooled host; migrations use the direct host. Passwords are generated without echo and never written to files.

**Proxy probe (external, not product code).** Deploy a throwaway service, `ip-probe`, from the pinned node image with an inline echo of `X-Forwarded-For` and the socket address. Curl it with and without a spoofed header, compare with the real public IP, then delete the service.

**Proxy trust.** Fastify `trustProxy: n` takes the address n hops back. If Cloud Run appends the client address as the rightmost `X-Forwarded-For` entry, the setting is 1. That is to be measured, not assumed.

## Verification

**Commands:**
- the CLAUDE.md full gate, in CI order -- expected: all pass
- `docker build` + `docker run` of the image with a fake DB URL, then `node tooling/staging-smoke.mjs --allow-http http://127.0.0.1:8080` -- expected: pass; `docker history` and a file scan show no secret
- staging (external): a real `main` run, the smoke checks, the header capture and the probe -- recorded in `docs/staging-checklist.md`

## Implementation Notes

Routine choices made during implementation (2026-12-10), none changing the frozen intent:

- **Proxy trust as a function.** Fastify 5.12.8 treats a numeric `trustProxy` as trusting nothing (`lib/request.js`: "Hop-count-only trust cannot validate the immediate peer. Fail closed"), so `buildApp` passes `(address, hop) => hop < trustProxyHops`. This is safe only where every request arrives through the measured proxies, which is the case on Cloud Run; the probe measures the count.
- **Security headers on every path.** Besides the root `onSend` hook, `handleFrameworkError` (undecodable URLs skip `onSend`) and the raw 500 written when a later `onSend` hook fails set them too (`problem.ts`). The unit test covers handler, guard 401/404, framework error, backstop and raw 500.
- **`CMS_STATIC_DIR` errors** become `ConfigurationError("CMS_STATIC_DIR <problem>[: <file>].")`; anything other than a `CmsStaticError` becomes "could not be read". `PORT`/`HOST` moved into `listenOptions` and the signal handling into `closeOnSignals` (both in `production.ts`), so `server.ts` stays a thin, untested entry point while the logic is unit-tested.
- **Image.** `pnpm deploy --prod` needed `files` in `apps/api/package.json` (`dist`, `migrations`) and `packages/contracts/package.json` (`dist`). The context is an allowlist `.dockerignore`. The `apps/cms` `start` script was removed: `next start` cannot serve an `output: "export"` build.
- **Pipeline identities and variables.** The image job runs outside the `staging` environment, so its token cannot match the pull and deploy bindings (`attribute.environment/staging`); it therefore reads `GCP_PROJECT_ID`, `GCP_REGION`, `GCP_AR_REPOSITORY` and `GCP_WIF_PROVIDER` as **repository** variables. `TRUST_PROXY_HOPS` is a `staging` environment variable rather than a literal in the workflow, so it holds the measured value and the deploy fails while it is unset. `GCP_PROJECT_NUMBER` is not read by the workflow (provisioning derives the provider name from it).
- **Push and pull** use `token_format: access_token` with `docker login --password-stdin` and no credentials file; both log out before anything else runs, and the migrator container gets only `MIGRATION_DATABASE_URL` (`--read-only --cap-drop ALL --security-opt no-new-privileges`).
- **Tags** are `<sha>-<run id>-<attempt>`: with immutable tags, a re-run's rebuild (a new digest) could not reuse `<sha>`.
- **Concurrency.** Migrate and deploy each have their own group (`staging-migrate`, `staging-deploy`). With one shared group, an older run's deploy entering the queue would cancel a newer run's pending migrate, leaving the newest commit undeployed.
- **Smoke URL** comes from the deploy job's verified output (the deploy checks that the service URL equals `STAGING_URL`), so the smoke job needs no environment.
- **Hardening check** gained four rules: no workflow-level `id-token: write`/`write-all`; no checkout after a cloud-auth step; no package manager or `docker build` after it; no checkout in a job with both `environment` and `id-token: write`.
- **Provisioning.** `provision.sh gcp | neon | probe | github`. `neon` runs psql from the pinned `postgres:18.6` image and pipes the generated URLs straight into Secret Manager and `gh secret set`. `neon-roles.sql` grants the owner role `SET` on `portfolio_migrator` for the duration of the script, because PostgreSQL 16+ requires it for `CREATE DATABASE ... OWNER` and a CREATEROLE creator does not get it by default; it revokes `TEMP, CREATE` as the database owner (a non-owner's `REVOKE` only warns) and ends with a check that fails unless both roles are plain. `github` restricts the `staging` environment to `main`, which keeps the migration secret away from other branches. The budget adds a 100 % forecast alert. (Superseded details in the Plan Change Log's review-fix entry.) The Cloud Run placeholder `hello` image is referenced by tag (replaced by the first deploy).
- **Checklist.** A "Staging pipeline" row (owner 4.1, M1) records AC1 once a real run exists.

### Verification (final tree, after review patches, 2026-12-10; run by the orchestrator)

- **Full gate**, in CI order, as one sequence:
  - `pnpm build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`: pass.
  - `pnpm test`: 1,684 tests pass.
  - `test:integration`: 484 tests pass on PostgreSQL 18.6, and 484 on 17.12 (digest-pinned loopback containers).
  - `test:build`: 8 tests pass, including the new CMS export ↔ loader test.
  - `build`, `tokens:check`, `check:workflows`, `audit:deps`, `check:bundle`: pass.
  - `test:e2e`: 275 tests pass.
- **Image:**
  - `docker build` of the final tree is 89 MB, runs as user `node`, and has only non-secret variables in its environment.
  - Its contents are `dist/`, `migrations/`, production `node_modules` and the 684 KB CMS export. It holds no tests, `.ts` sources or env files.
  - `gitleaks dir` over `/app`: no leaks.
  - `docker run` with a fake `DATABASE_URL`, then `node tooling/staging-smoke.mjs --allow-http http://127.0.0.1:8080`: all six checks pass.
  - `curl -I /` shows every security header. `docker stop` returns in 0.2 s (SIGTERM handled).
- **Implementer-run checks** that the orchestrator did not repeat:
  - actionlint and shellcheck: clean.
  - Local end-to-end of `neon-roles.sql` and the image's migrator on a throwaway PostgreSQL 18.6: idempotent; applied 0001–0006; refused the owner role; `/api/export` returned 200 as `portfolio_api`.
- **After the Owner review follow-up (2026-12-10, final tree):** the gate above minus `test:integration` (no change reaches database code since its run) passed again: 1,684 unit, 8 build, 275 e2e; actionlint and shellcheck clean.
- **Provisioning verification (2026-12-10, real accounts; no staging deployment yet):**
  - `provision.sh gcp`, `probe`, `neon` and `github` ran against project `personal-portfolio-staging` and Neon project `personal-portfolio-staging` (PostgreSQL 18.7, `aws-eu-central-1`). The Neon owner password was entered in a hidden macOS dialog and piped to the script's prompt; no credential appeared in output.
  - Billing: the project is linked to an open USD billing account; the `portfolio-staging` budget is $5 with 50/90/100 % and 100 % forecast alerts, scoped to the project; a re-run finds it (no duplicate).
  - IAM read back: `gha-image-push` writer and `gha-image-pull`/`gha-deploy` reader on the `portfolio` repository only; `gha-deploy` `run.developer` on the project and `serviceAccountUser` on `api-staging` only; `api-staging` `secretAccessor` on `staging-database-url` only; no user-managed service-account keys on any of the four.
  - WIF provider active, issuer GitHub, condition pinned to repository id, `refs/heads/main` and `push`; the pusher bound by repository, puller and deployer by `environment/staging`.
  - Artifact Registry: Docker, immutable tags, cleanup policy applied (not dry run). Secret: one enabled version, replicated in `europe-west3` only.
  - Cloud Run `portfolio-api-staging` (placeholder `hello` image): `api-staging` identity, 1 vCPU, 512 MiB, min 0, max 1, concurrency 80, timeout 30 s, CPU throttling on (request-based billing), `allUsers` invoker. Both service URLs redirect HTTP to HTTPS with 302 (accepted by the smoke check).
  - Proxy probe: `X-Forwarded-For` gains the client address as the rightmost entry; a client value stays left of it; `X-Forwarded-Proto` is rewritten to `https`; `X-Forwarded-Host` passes through unchanged (client-controlled). `TRUST_PROXY_HOPS=1`. The probe service was deleted.
  - Database, as `portfolio_api` with the real runtime URL from Secret Manager: psql (`verify-full`) and node-postgres (`verify-full`, TLS 1.3, certificate authorized; local Node 24, the image runs Node 26) connect through the pooler. Both roles are plain (no superuser, CREATEROLE, CREATEDB, BYPASSRLS, memberships); `portfolio` is owned by `portfolio_migrator`; `portfolio_api` has CONNECT only (no CREATE, TEMP or `public` CREATE); no tables yet.
  - Spend cap (set by the Owner in the console, 2026-12-10, reported by the Owner): budget `portfolio-staging-cloud-run-cap`, "Spend cap enforcement", project `personal-portfolio-staging`, service Cloud Run, $5 monthly, status "Configured", notifications at 50/80/100 %; the console states an enforced cap resets at the start of each month and resumes paused services. The $5 alerts-only budget stays alongside it. Enforcement itself is untested.
  - GitHub: environment `staging` restricted to branch `main`; one environment secret (`STAGING_MIGRATION_DATABASE_URL`); environment variables `CLOUD_RUN_SERVICE`, `STAGING_URL`, `TRUST_PROXY_HOPS=1`, `EXPORT_CREDENTIAL_SHA256`; repository variables `GCP_PROJECT_ID`, `GCP_REGION`, `GCP_AR_REPOSITORY`, `GCP_WIF_PROVIDER`.
- **Deployment verification (2026-12-10, `main` run 48594831440 at merge commit d3e51d9, all 14 jobs green):**
  - Staging image: built, then pushed as `api@sha256:536a9fe83f5f879ccf500653c7adcea237948e186f74691a7a6608c091af56a7` (tag `<sha>-48594831440-1`); `docker image inspect` reported the registry digest on the hosted runner.
  - Staging migrate: head of `main` confirmed; applied 0001–0006 as `portfolio_migrator` on the Neon direct host. Read back as `portfolio_api`: 6 tables in `public`, the ledger in `portfolio_migrations`, no `public` CREATE for the API role.
  - Staging deploy: revision `portfolio-api-staging-00002-tm5`, Ready, serving 100 %, image equal to the pushed digest; `api-staging` identity, 1 vCPU, 512 MiB, max 1, concurrency 80, timeout 30 s, CPU throttling; env `API_COMMIT_SHA=d3e51d9…`, `TRUST_PROXY_HOPS=1`, `EXPORT_CREDENTIAL_SHA256`, `DATABASE_URL` from `staging-database-url:latest`.
  - Staging smoke: 7/7 in CI; rerun from outside against both service URLs: passed. Headers observed on `/`, a 401 and a 404: HSTS, `nosniff`, `Referrer-Policy`, `X-Frame-Options`, COOP/CORP, `X-Robots-Tag: noindex, nofollow`, the CSP. `/_next/static/` assets are immutable; `/index.html` and `/projects` are the guard's 404.
  - Logs: the run log holds no secret (gitleaks matched only the image tag and the export digest); the revision's application logs are info-level only, and its warnings are request logs of the expected 401/404s.
  - Client IP: the probe's header shape plus `TRUST_PROXY_HOPS=1` on the revision plus `trust-proxy.test.ts`, as the acceptance criterion defines; `request.ip` itself is not observable without product diagnostics, which the plan forbids; 7.4 observes it through rate limiting.
  - Recorded in `docs/staging-checklist.md` (Staging pipeline; the 4.1 parts of Served headers and 404s, and Proxy trust and client IP).
- **Still open, outside 4.1:** spend-cap enforcement (configured, never triggered); the 9.15 and 7.4 parts of the shared checklist rows.

**Closure:** `done` 2026-12-10, merged as d3e51d9 (PR #47); `main` CI 48594831440 green, including the four staging jobs.

### Owner Learning Summary (AI-generated)

**What was built.**
- One container image now holds both the Fastify API and the static CMS.
- At startup the API reads the CMS export into memory and registers each file as an explicit `public` route. The fail-closed guard from 5.1 therefore still answers every other path: `/nope` and `/api/nope` get the same 404 problem, and `/api/projects` the same 401. No request ever touches the file system, so path-traversal bugs cannot happen by construction.
- A root `onSend` hook adds HSTS, `nosniff`, `X-Robots-Tag: noindex` and a CSP with only `frame-ancestors`/`base-uri`/`object-src`/`form-action` to every response. The script policy is left to 8.1, because Next's static export uses inline scripts and a premature `script-src` would break hydration.

**How delivery works.**
- On a push to `main`, four jobs run after every check passes:
  1. **Image:** `docker build` runs with no credential present. Only then does the job get a 10-minute push token, and it pushes.
  2. **Migrate:** runs the same image's migrator against Neon as `portfolio_migrator`.
  3. **Deploy:** `gcloud run deploy --image …@sha256:…`, then a check that the revision serving 100 % of traffic runs exactly that digest.
  4. **Smoke:** checks with no credential at all.
- A failed job skips everything after it. GitHub's default `needs` semantics do this, as long as no `if:` uses `always()` or `!cancelled()`; the wiring test enforces that.
- Deploying by digest instead of a tag means "what runs" is a content hash nobody can repoint.

**Why Workload Identity Federation.**
- There is no Google key to leak or rotate. GitHub issues a signed OIDC token per job, and Google exchanges it for a short-lived token only if the claims match.
- The claims checked are: this repository's numeric id, `refs/heads/main`, `push`, and, for pull and deploy, the `staging` environment.
- A pull request or another branch cannot obtain any Google credential at all.

**Pitfalls worth knowing.**
- **Proxy trust.** Behind Cloud Run the socket peer is Google's front end, not the visitor. The real client IP is in `X-Forwarded-For`, and the client can prepend fake entries to it. With `TRUST_PROXY_HOPS=1`, `X-Forwarded-For: 6.6.6.6, 203.0.113.7` resolves to `203.0.113.7`, the entry Google appended. If set too high, an attacker picks their own IP and bypasses 7.4's rate limits. That is why the hop count is measured on the host, not assumed.
- **Neon roles.** Roles created in Neon's console silently join `neon_superuser`. Roles are therefore created in SQL, and a final check fails if either has any extra power.
- **Cost.** Cloud Run's free tier makes staging about $0. The danger is abuse traffic, which max-instances does not bound for requests and egress. Budgets only alert; the spend cap is what stops spending.

**Verified vs. open.** Verified: everything local, and the provisioned accounts, identities, database and proxy behaviour, listed above. Open: everything that needs the first real `main` run, listed under "Not verified".

## Plan Change Log

- 2026-12-10, review fixes: `.browserslistrc` is in the image context, so the image's CMS compiles for the declared targets. `apps/api/build-tests/cms-export.test.ts` (`pnpm test:build`, type-checked through `apps/api/tsconfig.build-tests.json`) builds `apps/cms` and loads the export with `loadCmsExport`; `tooling/ci-scope.mjs` treats it and `cms-static.ts` as shared, with a tripwire. `provision.sh`: `ensure_environment` runs before `neon` stores the migration secret; psql gets only `PG*` environment variables (owner password via `read -rs`, `verify-full` with the host's CA bundle mounted, because the postgres image has no CA store); the probe deletes itself through an EXIT trap and also records `X-Forwarded-Host`/`-Proto`; the cleanup policy keeps 5 images and deletes only those older than 14 days (residual risk and storage in README). README states that a hop count above 0 also trusts `X-Forwarded-Host`/`-Proto` for `request.host`/`protocol`, which product code must not rely on. The route enumeration compares protected routes with the CMS-less production app; the deploy comment names only the settings it passes.
- 2026-12-10, Owner review follow-up (no new review): (1) the spend cap is recorded as no ceiling, because Google's Cloud Run networking page says caps fully cover egress only with Direct VPC egress, which staging does not add; (2) the README states that Cloud Run imports the image at deploy time, so cleanup never stops the serving revision, and that rollback to a revision whose image was deleted is undocumented (rebuild instead); (3) `gha-deploy` gets `artifactregistry.reader` on the repository, which Cloud Run's deploy documentation requires and the plan had missed; (4) the image job's `id-token: write` exposes the OIDC request variables to every step, but dependency code runs only inside `docker build`, whose containers do not inherit the host environment (checked locally: a `RUN env` saw only `HOME`, `PATH`, `PWD`, `SHLVL` with both variables set on the host). No material gap; the build step now also unsets them for the build client; (5) Neon's AWS inactivity deletion stays unconfirmed.

- 2026-12-10: Implementation choices above (repository variables for the image job, `TRUST_PROXY_HOPS` as an environment variable, per-job concurrency groups, run-unique tags, the smoke URL from the deploy output, the hop-count function). No change to Intent, Boundaries or the I/O matrix.

- 2026-12-10, routing note (orchestrator): finding 2 belongs to the bad_plan class. The Code Map said "no ci-scope change" and missed the API's runtime read of the CMS export. The workflow's loopback would revert about 3,000 lines to re-derive them. The fix is additive and isolated (one build test, two shared-scope paths, one tripwire), so it was applied as a patch on the existing tree instead, and this entry records the amendment. KEEP: the per-file public routes, the root `onSend` headers, the credential ordering in the image job, and the head-of-main checks.

## Review Triage Log

Pass 1, 2026-12-10, lens `quick`: 12 findings. Verdicts: 0 high, 6 medium, 6 low, 0 false, 0 maybe-false; 11 patched (10 by the implementer, the CLAUDE.md line by the orchestrator), 1 rejected, 0 deferred.

| # | Finding | Verdict | Route | Evidence / action |
|---|---|---|---|---|
| 1 | `.browserslistrc` missing from the image context, so the image's CMS compiles for Next's default targets | medium | patch | `.browserslistrc` sits at the root and Next walks up to it; the allowlist did not include it. Now re-included and copied in. |
| 2 | No PR check runs `loadCmsExport` on the real CMS export; ci-scope not updated although the API reads `apps/cms` output (CLAUDE.md "Dependencies between sides") | medium | patch (bad_plan class, see Change Log) | Confirmed: unit tests use the fixture, and the e2e server serves any file. Added a build test under `apps/api/build-tests/`; `cms-static.ts` and the build test are now shared scope, with a tripwire. |
| 3 | `provision.sh neon` stores the environment secret before the `staging` environment exists | medium | patch | Confirmed: the environment was only created in `github`. `ensure_environment` now runs first in `neon`. |
| 4 | The Neon owner URL, password included, was passed to psql as an argument | medium | patch | Confirmed: `sh -c 'exec psql "$NEON_OWNER_URL"'`. Now `PG*` environment variables only; the password is read with `read -rs`. |
| 5 | The probe leaves a public echo service behind when curl fails | medium | patch | Confirmed: `set -e` exits before the delete. Added an EXIT trap. |
| 6 | Hop-0 trust also takes `request.host`/`protocol` from `X-Forwarded-Host`/`-Proto`, unmeasured | low | patch | Confirmed in Fastify 5.12.8 `lib/request.js`; no code reads those fields today. Documented the constraint; the probe records the headers. |
| 7 | The hardening rule misses `node`, `bash`, local actions and `docker run` after a credential | low | rejected | Real but narrow. The README describes the rule's narrow scope accurately, the boundary itself holds by job structure (verified in `ci.yml`), and a broader pattern would flag the image job's own legitimate push step. |
| 8 | The Artifact Registry cleanup policy (keep 3) can delete the serving or rollback image | medium | patch | Superseded and failed runs count toward the 3. Cloud Run behaviour with a deleted image is unconfirmed, so it is treated as real. Now keeps 5 and deletes only images older than 14 days; the residual risk is documented. |
| 9 | README "Browser and accessibility" still says `next start` | low | patch | Confirmed stale; corrected. |
| 10 | CLAUDE.md "Local verification" names `apps/cms/.next` | low | patch (orchestrator) | Confirmed stale. The workflow would defer agent-context edits, but DoD item 6 requires updating CLAUDE.md in the same change. One phrase changed to `apps/cms/out`. |
| 11 | `route-policies.test.ts` hardcodes 10 protected routes | low | patch | Confirmed; now compared with the CMS-less production app. |
| 12 | The deploy comment claims every setting is passed | low | patch | Confirmed: ingress and startup boost are not passed. The comment and README are narrowed. |

After the patches, the full gate in CI order ran again on the final tree and passed, as did the image build and smoke checks (see Verification below).
