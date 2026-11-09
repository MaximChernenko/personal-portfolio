#!/bin/sh
# Pre-commit secret scan, run by Lefthook (lefthook.yml) from the repository root.
# Scans the staged changes with gitleaks, using the same flags as the CI
# secret-scan job (default rules, --redact). Fails closed: a missing scanner,
# a finding or a scanner error all block the commit.
set -u

# The gitleaks version CI uses (single source: .github/workflows/ci.yml).
expected=$(sed -n 's/^ *GITLEAKS_VERSION: *//p' .github/workflows/ci.yml | head -n 1)

if ! command -v gitleaks >/dev/null 2>&1; then
  echo "pre-commit: commit blocked: gitleaks is not installed." >&2
  echo "  Install gitleaks ${expected:-(see .github/workflows/ci.yml)} (macOS: brew install gitleaks), then commit again." >&2
  exit 1
fi

actual=$(gitleaks version 2>/dev/null || true)
if [ -n "$expected" ] && [ "$actual" != "$expected" ]; then
  echo "pre-commit: warning: local gitleaks ${actual:-unknown} differs from CI's ${expected}; findings may differ." >&2
fi

gitleaks git --pre-commit --staged --redact --verbose --no-banner .
status=$?
if [ "$status" -ne 0 ]; then
  echo "" >&2
  echo "pre-commit: commit blocked: gitleaks found a possible secret or failed (exit ${status})." >&2
  echo "  Secret values above are redacted. Remove the secret from the staged changes" >&2
  echo "  (rotate it if it is real), then commit again. Do not bypass this hook." >&2
  exit 1
fi
