---
title: 'deploy-site workflow: serialized build and deploy to Cloudflare Pages behind Access'
type: 'feature'
ticket: '15'
created: '2026-12-10'
status: 'review'
baseline_revision: 'd3e51d9'
route: 'full'
risk: 'high'
review: 'quick'
lenses_ran: ['quick']
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/simplification-proposal-2026-12-09.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/v1-host-capabilities.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/v2-publish-visible.md'
---

# Story 9.15 plan

## Scope

One `deploy-site` workflow (AD-10, AD-11, AD-12, AD-20, AD-22, AD-24) on Cloudflare Pages + Zero Trust Free (V1, Owner Decisions 8 and 9), staging only. Absorbs 9.11, 9.16, 9.17 and the site parts of 4.3 and 4.4.

- **Triggers:** `workflow_dispatch` (later the API's dispatch and Rebuild site, 9.12) and `workflow_call` from the main pipeline after `staging-deploy` succeeds; `staging-smoke` runs after it (AD-20 order). Workflow-level `concurrency: deploy-site-staging`, `cancel-in-progress: false`.
- **Build job** (environment `staging-site-build`: `SITE_EXPORT_CREDENTIAL`, `SITE_ARTIFACT_KEY`; no deploy or DB credential): fetch `/api/export` over HTTPS (credential via curl stdin config, body never printed), build `apps/site` from it (output withheld: it can name content), `tooling/site-release` prepares the release (option-B meta CSP per HTML file, `_headers`, `version.json` = export `contentVersion` + run commit), Verify gates (internal links, Owner-only-marker and optional anonymized-name denylist scan, axe serious/critical on every page incl. 404 bodies at unknown paths), then gpg AES-256 encryption (Owner Decision 1) and upload with 1-day retention.
- **Deploy job** (environment `staging-site-deploy`: Pages deploy token, Access service-token pair, artifact key; optional purge token and zone): sparse checkout of the wrangler lockfile only, `npm ci --ignore-scripts` of pinned wrangler 4.171.0 (V2-verified on classic Pages), no project dependencies and no repository script. Reads the deployed identity (Pages API canonical deployment; then the served `version.json` through Access with cache bypass), GitHub compare for ancestry, the tested decision step refuses a lower `contentVersion` or a non-descendant commit, deploys, polls the served `version.json` until it matches, deletes every superseded deployment, purges when a zone is configured (none on `pages.dev`: notice), and checks that unauthenticated requests are refused by Access.
- **Site:** a valid export with zero Projects builds the Homepage (F6): the Project route generates one reserved non-slug parameter that renders not-found, and `finalize-export` deletes it. Version skew: a `ChunkReload` island reloads once when a `/_next/static/` file or a dynamic chunk fails (deleted superseded deployments), guarded per path for 10 s (added after review finding 1).
- **Hardening:** `check-workflows` allows `upload-artifact` only with `retention-days: 1`; a deploy-site wiring test pins the job split, secrets per job, sparse checkout, no package manager but the locked wrangler install, and `needs`.
- **Provisioning:** `tooling/site-release/provision.sh` (Owner Decision 2): Pages project, two Access apps (site and previews: Owner email; `/version.json`: also the service token), service token, GitHub environments, variables and secrets; rotates the export credential (README: 9.15 rotates it). Values go straight into `gh secret set`, never printed.

**Not in scope:** CMS status and dispatch (9.12), removal runs (12.1), emergency-takedown verification and stale-asset Access (19.3), production and a custom domain, automatic retries or scheduled runs.

## Acceptance criteria (ticket verify)

1. A run deploys the staging site with an empty live set; the checklist records Access refusing unauthenticated requests on the site and per-deployment URLs, the served headers and per-locale 404s.
2. A re-run of an older run is refused by the version and ancestry check: script test plus one observed refusal.
3. A forced build failure keeps the old site (`fail_build` dispatch input; the deploy job needs the build).
4. The build job holds no deploy credential (CI wiring test).

## Test plan

- Unit: `tooling/site-release/*.test.mjs` (prepare, CSP, headers, links, scan); the decision step's bash run on every case; deploy-site wiring and `check-workflows` rule tests.
- Build regression: an empty export builds Homepage and 404s, no `work/` output.
- CI dry run: the Chromium e2e job prepares and verifies the fixture release (the same gates the workflow runs).
- External (post-merge `main` run, recorded in `docs/staging-checklist.md`): criteria 1–3; criterion 2's observed refusal needs a second `main` commit.

## Risks and decisions

- **Owner Decision 1 (2026-12-10):** the repository is public, so the artifact is gpg-encrypted with `SITE_ARTIFACT_KEY` (both environments).
- **Owner Decision 2 (2026-12-10):** provisioning by script with a short-lived provisioning token and a Pages-Edit-only CI token.
- Concurrency of a called workflow: GitHub documents no rule; issue reports show a called workflow holds its own lease, so the group name differs from the caller's. Confirmed only by hosted runs.
- `pages.dev` has no purge and Access on stale assets is unverified (V1 R3): not claimed; 19.3.
- CI logs are public: build and wrangler output are withheld, gates print counts, rule ids and file indexes only.

## Review triage (one focused review, quick, 2026-12-10)

| # | Finding | Severity | Disposition |
|---|---|---|---|
| 1 | Ticket's "full reload on a chunk-load error" not implemented | medium | Fixed: `apps/site/app/chunk-reload.tsx`, unit tests and one Chromium e2e test |
| 2 | Playwright and CSP-insertion errors could print page paths (slugs) to public logs | medium | Fixed: per-page failures become generic findings; both CLIs withhold error details unless `--show-paths` |
| 3 | Deletion trusted `total_pages`, could stop after page 1 | low–medium | Fixed: pages until an empty page, fails at the 50-page cap |
| 4 | A failed or refused `deploy-site` skips the API smoke | low–medium | Accepted: AD-20 orders smoke after the site; documented in README |
| 5 | A `success: true` response without `.result` read as "nothing deployed" | low | Fixed: requires `.result.canonical_deployment` to be present |
| 6 | Post-deploy Access check skipped when a later step failed | low | Fixed: the new deployment is read and checked right after the upload |
| 7 | wrangler's `.bin` on `PATH` for credentialed steps | low | Fixed: wrangler runs by path; nothing added to `PATH` |
| 8 | Cone-mode sparse checkout included every root file; wrangler ran at the root | low | Fixed: non-cone, three files; wrangler runs in its own directory |
| 9 | Compare direction not pinned by a test | low | Fixed: wiring test asserts `compare/$DEPLOYED...$ARTIFACT` and the read step |
| — | Called-workflow concurrency undocumented | uncertain | Delete step now re-reads the serving deployment and stops if it changed; hosted runs confirm the group |
| — | Access app API body (destinations, inline policies) | uncertain | Settled by the first provisioning run |

## Verification

Final tree, 2026-12-10, local (macOS, Node 24.12.0 locally; CI pins `.nvmrc`):

- `actionlint` on both workflows and `shellcheck` on both provisioning scripts: clean.
- `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test` (45 files, 1,758 tests) `&& pnpm test:build` (9, incl. the empty live set) `&& pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm audit:deps && pnpm check:bundle && pnpm test:e2e` (276): all pass.
- Not run: `pnpm test:integration` (no change reaches `apps/api` database code, migrations, fixtures or the integration config).
- Release dry run on the fixture: `release.mjs` then `verify.mjs` on Chromium, Firefox and WebKit: all gates pass; planted Owner-only marker, unhashed inline script and missing `alt` are each caught on all three engines, reported by file number only.
- Workflow step scripts run locally from the YAML: the export fetch against the real staging API with an unknown credential reports `401 (body withheld)` and leaves no file; schema check, build, prepare, verify and gpg encrypt pass; decrypt round-trips with the right key and fails with a wrong one.
- wrangler 4.171.0 installs with `npm ci --ignore-scripts` (81 packages, `npm audit` 0 findings).
- GitHub provisioning (`provision.sh github`, 2026-12-10): `staging-site-build` and `staging-site-deploy` exist, deployable from `main` only; `SITE_EXPORT_URL`, `SITE_ARTIFACT_KEY` (both) and `SITE_EXPORT_CREDENTIAL` set; the export digest in `staging` rotated (the API takes it at its next deploy).

- Concurrency: `queue: max` added (GitHub changelog 2026-05-07: up to 100 pending runs FIFO, valid only with `cancel-in-progress: false`); actionlint 1.7.12 does not know the key yet, so it is linted with that one message ignored. Whether a called workflow honours it is undocumented: the hosted run is the evidence.
- Cloudflare provisioning (`provision.sh cloudflare`, 2026-12-10; provisioning token entered through a hidden macOS dialog, never on disk): Pages project created (Direct Upload, production branch `main`); service token created (1 year) and stored as `CF_ACCESS_CLIENT_ID`/`CF_ACCESS_CLIENT_SECRET`; Access applications read back: site and `*.` hostnames admit only the Owner's e-mail, `/version.json` the service token and the Owner. The identity-provider list came back empty, so the applications are not pinned to one provider; the login page an anonymous request reaches offers One-time PIN.
- Anonymous access before any content: the workflow's own pre-deploy Access step, run locally from the YAML against staging, saw 302 to the Access login for the site root, `/version.json` and an unknown path. A not-yet-existing per-deployment hostname fails TLS (curl 35), so the step no longer probes one; the new deployment's URL is checked right after the upload.
- CI deploy token: stored as `CLOUDFLARE_API_TOKEN` (`staging-site-deploy`) on 2026-12-10, after a check through the hidden dialog: active; reads the Pages project and its deployments; Access applications and service tokens answer `success: true` with 0 visible (an Access-permitted token sees the two applications). Two earlier attempts were refused by a coarser HTTP-status-only check, which Cloudflare's filtered 200 answers defeat. The provisioning token was revoked by the Owner the same day.
- Pre-commit: gitleaks on the 31 changed and new files found no leak; none holds the account id or the Owner's e-mail; no `.env.provision` exists. Final full gate (above command list, without integration) re-run on the final tree: all pass (1,758 unit, 9 build, 276 e2e), plus actionlint (with the `queue` key ignored) and shellcheck.

- Post-merge `main` run 48627309075 at 45fb6e0 (PR #48), 2026-12-10: every check job and the staging image, migrate and deploy jobs passed; the API revision `portfolio-api-staging-00003-rxn` runs the rotated export digest. GitHub expanded the called workflow (`queue: max` accepted). `Deploy site / Build and verify` failed at "Fetch the export": `SITE_EXPORT_CREDENTIAL` was empty, because a called workflow receives only the secrets its caller passes, environment secrets included (GitHub "Reuse workflows"); the wiring test had pinned the caller to pass none. Nothing was fetched or deployed; the deploy job and smoke were skipped. Fixed on `story/9-15-deploy-site-secrets`: the caller passes the seven names, the called workflow declares them, and the wiring test pins both.

- `deploy-site` run 48629300136 (Owner-dispatched path, on `main` at 45fb6e0, 2026-12-10), the first deployment: export schema 1, content version 0; release with 6 HTML files; links (88), scan (31 files, 17 markers) and pages (6, axe/status/CSP) passed; encrypted artifact uploaded; deploy job: Access 302 on root, `version.json` and an unknown path; "First deployment"; Access 302 on the new deployment URL; served `version.json` equal to the release on the first poll through the service token; 0 superseded deployments. No content, slug or secret in the public log; GitHub echoes the job's non-secret variables (account id, project and deployment hostnames, API URL) in each step's `env` block.
- `fail_build` drill, run 48629999558: the build failed at "Forced build failure (drill)", 0 artifacts, deploy job skipped; afterwards deployment 2499fc27 (the one run 48629300136 deployed, which a later deploy would have deleted) still served content version 0 at 45fb6e0 (Owner session read). Criterion 3 met.
- Real-host headers and 404s (Owner One-time PIN session, read-only, session token deleted afterwards): recorded in `docs/staging-checklist.md`. **F11 fails on the real host:** `/en/404`, `/uk/404`, `/404` answer 200 with the not-found body; the `.html` and trailing-slash forms 308 to them. Proposed fix (Owner decision): release-written `_redirects` sending `/404`, `/en/404`, `/uk/404` to their Homepage; unverified until deployed.

**Pending (external):** the `main` pipeline's called `deploy-site` passing end to end (needs PR #49's secret passing); the F11 404-status fix or an Owner acceptance; an observed stale re-run refusal once a second `main` commit exists (criterion 2, row "Stale re-run refused"); whether called and dispatched runs share the queue (needs concurrent runs).

## Owner Learning Summary

- A public repository changes the threat model of CI: logs and artifacts are readable by anyone signed in, so the build withholds its own output, gates report file numbers, and the only artifact is encrypted.
- The stale-release guard is a pure step that reads only its environment, which lets a unit test run the exact bash the workflow runs instead of a copy.
- Next's static export refuses a dynamic route with no parameters; one reserved, invalid-slug parameter that renders not-found and is deleted afterwards keeps the Homepage publishable with an empty live set.
- Deleting superseded deployments (needed for removal) creates version skew for open pages; a guarded one-time reload is the small counterpart.
- What stays unverified is named: called-workflow concurrency, the Access API body, the real-host headers and 404s, and removal (19.3).
