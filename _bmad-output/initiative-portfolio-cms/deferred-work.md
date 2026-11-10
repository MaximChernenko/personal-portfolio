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
