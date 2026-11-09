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
