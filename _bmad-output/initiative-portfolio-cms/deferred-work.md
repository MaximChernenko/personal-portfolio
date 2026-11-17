# Deferred work: Portfolio CMS

Work deliberately left out of a story, with the reason and what would bring it back.

## Pre-commit secret scan (story 2, R4)

- **Deferred on**: 2026-11-09, Owner decision at plan approval of story 2 ("Initial CI workflow with secret scanning").
- **What**: R4's "before commit" half, a local hook that refuses a commit containing a secret.
- **Why**: an unmanaged Git hook is not portable (each clone must install it by hand), and no hook manager (husky, lefthook, pre-commit) is wanted now.
- **Current mitigation**: the CI `secret-scan` job scans every commit of every PR with gitleaks; the README documents an optional manual staged scan, `gitleaks git --pre-commit --staged --redact`.
- **Status**: R4 is met for CI only; "the pre-commit hook refusing it locally" is not implemented.
- **Revisit when**: a hook manager is adopted, or a second contributor joins.
- **Resolved**: 2026-11-09, Owner decision. Lefthook 2.2.2 runs a gitleaks scan of staged changes on every commit (`lefthook.yml`, `tooling/pre-commit-secret-scan.sh`), installed by `pnpm install`; it fails closed. R4's "before commit" half is now implemented.

## Work index page (from story 6.4, Owner decision Q1)

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/tickets/story-persistent-header-navigation-and-static-homepage-plan.md`
  summary: A small follow-up story, intended after 6.1, that builds the MVP Work index (`/work/`, Projects newest first, the approved "No projects are published yet." empty state) and adds the header Work nav cell and the Homepage "View work" primary button.
  evidence: No ticket in the tree builds the Work index, so 6.4 cannot render a working Work link. The Owner decided on 2026-11-10 to render only real destinations in 6.4 and to track R1's Work navigation as open until this story lands. The 6.6 not-found page's "Work" link depends on it too. The PO adds it to the ticket tree.

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/tickets/story-tracer-project-page-from-a-fixture-export-plan.md`
  summary: A schema-valid export with zero Projects makes `build:export` fail, so the site (Homepage included) cannot be published while no Project is live.
  evidence: Verified 2026-11-13 on Next.js 16.4.5: `SITE_EXPORT_FILE=<fixture with projects: []> pnpm run build:export` exits 1 with `Page "/en/work/[slug]" returned an empty array from "generateStaticParams()". With "output: export", at least one route must be generated.` It fails closed (no `out/`). `exportSchema` accepts `projects: []`. Owner Decision 4 of Story 6.1 keeps publication handling with Epic 9 (`site-sync`) or the 6.6 locale routing; the Owner decides where the empty-export case is handled.
  decision: 2026-11-13, Owner (6.1 build review). Deferred to Epic 9, which owns the publication snapshot and site build integration: story 9.15 (site-sync workflow and build job); story 9.17 (Preflight, first deployment with an empty live set) depends on it. A valid export with `projects: []` should eventually publish the Homepage without Project pages. For 6.1 the fail-safe build failure is an accepted limitation: no routing change, no dummy Projects, no special-case build infrastructure. Not assigned to 6.6.

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/tickets/story-tracer-project-page-from-a-fixture-export-plan.md`
  summary: Story 6.1 ticket criterion 1 still reads "static HTML with the Project's fields", while Owner Decision 1 renders only title, summary, role and key outcomes; criterion 4 has a dated Decision note but criterion 1 does not.
  evidence: The implementation follows Owner Decision 1. The ticket is Owner-owned and `bmad-build` never writes ticket files, so the Owner (or the PO) adds the matching note to criterion 1.
  resolved: 2026-11-13, Owner (6.1 build review). Criterion 1 now names the four MVP fields, with a dated Decision note in the ticket.

## Story 1.7 review (real-PostgreSQL harness and migration runner)

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/tickets/story-real-postgresql-test-harness-and-migration-runner-plan.md`
  summary: Database provisioning for staging and production (epic 4) must revoke `TEMP` and `CREATE` on the database from `PUBLIC`, make `portfolio_migrator` the database owner, keep `portfolio_migrator` out of any superuser role, and run migrations over a direct (session-mode) connection.
  evidence: The "no TEMP" guarantee for `portfolio_api` comes from the test harness's `REVOKE TEMP, CREATE ON DATABASE … FROM PUBLIC`, not from `0001_baseline.sql` (PostgreSQL grants TEMP to PUBLIC by default). The runner's role check refuses a superuser session and a role-switched session, but not a non-superuser migrator that is a member of a superuser role. Its session advisory lock and session timeouts do not hold through a transaction-mode pooler such as PgBouncer.

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/tickets/story-real-postgresql-test-harness-and-migration-runner-plan.md`
  summary: The migration CLI sets no client-side connect or query timeout, so a blackholed host or a network partition can hang a deploy-time migration until the OS TCP timeout.
  evidence: `pg` defaults to `connectionTimeoutMillis: 0` (none) and `migrate()` sets none; `statement_timeout` is server-side and cannot help when the network is gone. Not reproduced. The epic 4 deploy step should bound the migration step with a timeout, or the runner should get a connect timeout then.

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/tickets/story-real-postgresql-test-harness-and-migration-runner-plan.md`
  summary: The first story that adds a PostgreSQL function, or an `IDENTITY ALWAYS` column the API writes to, must handle defaults the baseline does not: `EXECUTE` on functions is granted to `PUBLIC` by default, and kysely-codegen 0.20.0 types `GENERATED ALWAYS AS IDENTITY` columns as insertable `Generated<T>`.
  evidence: `0001_baseline.sql` sets default privileges for tables and sequences only, so a `SECURITY DEFINER` function the migrator creates in `public` would be callable by `portfolio_api`. The implementer observed the identity typing while reproducing Decision 3 (PostgreSQL rejects the write with 428C9 unless `OVERRIDING SYSTEM VALUE`).

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/tickets/story-real-postgresql-test-harness-and-migration-runner-plan.md`
  summary: `pnpm check:workflows` does not enforce digest pinning of `services.*.image` or `container.image`, so a later edit that drops `@sha256:` from the integration job's PostgreSQL images would pass.
  evidence: `tooling/check-workflows.mjs` inspects `uses:` only (the plan's Code Map records this); the images are pinned today, via `${{ matrix.image }}`.

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/tickets/story-real-postgresql-test-harness-and-migration-runner-plan.md`
  summary: The Owner should say whether the CLAUDE.md "Imports" rule (`./…` only for the same directory; an alias across directories), written under "Frontend conventions", applies to `apps/api`, where `types.integration.test.ts` imports `./fixtures/fixture-database.js`.
  evidence: `apps/api` has no `@/*` alias, and the plan's Design Notes say a tsconfig alias does not resolve in `tsc` output run on Node. Resolving it means editing CLAUDE.md (an agent-context file) or adding an `apps/api` alias convention, both Owner decisions.
  resolved: 2026-11-14, Owner (1.7 build review). The import guidance under "Frontend conventions" does not apply to `apps/api`; the Node.js ESM relative import stays.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-tracer-create-and-read-a-draft-project-plan.md`
  summary: When Save (5.3) grants `portfolio_api` UPDATE on `content_item`, make `edit_version` strictly monotonic (only `+ 1`) in the database and grant only the Working Copy columns and `edit_version`.
  evidence: The Story 5.2 independent review reproduced that, with UPDATE, the API role could rewind `edit_version` (5 → 1) and recreate an old ETag, defeating If-Match; 5.2 closed it by granting no UPDATE (Review Triage Log row 4).
