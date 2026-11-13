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
