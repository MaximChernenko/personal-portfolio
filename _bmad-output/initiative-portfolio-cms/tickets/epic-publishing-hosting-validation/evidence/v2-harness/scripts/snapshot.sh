#!/usr/bin/env bash
# Produces the scratch-repository tree for V2 (ticket 2): the pinned snapshot
# commit of this repository (config.json snapshot.commit, via `git archive`,
# so only committed files and nothing local), minus every `_bmad*` path and
# every product workflow (ci.yml never runs in the scratch repository), plus
# the harness under v2-harness/ and exactly three workflows: v2-sync.yml,
# v2-scheduler.yml and v2-ops.yml. v2-catchup.yml is NOT included: it is
# committed only for the lost-dispatch scenario and removed right after.
#
#   bash scripts/snapshot.sh --dry-run          build the tree in a temp dir, check it, list it, delete it
#   bash scripts/snapshot.sh --out <empty dir>  build it as a git repository with branches main and state
#
# It never pushes. Pushing the --out repository to the scratch repository
# happens only after the Owner explicitly authorizes that push.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
root="$(git -C "$here" rev-parse --show-toplevel)"
cfg="$here/config.json"
read_cfg() { node -e "const c=require(process.argv[1]); console.log($1)" "$cfg"; }

mode=""
out=""
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) mode="dry"; shift ;;
    --out) mode="out"; out="${2:?--out needs a directory}"; shift 2 ;;
    *) echo "usage: snapshot.sh --dry-run | --out <empty dir>" >&2; exit 2 ;;
  esac
done
[ -n "$mode" ] || { echo "usage: snapshot.sh --dry-run | --out <empty dir>" >&2; exit 2; }

commit="$(read_cfg 'c.snapshot.commit')"
harness_dir="$(read_cfg 'c.snapshot.harnessDir')"
git -C "$root" cat-file -e "${commit}^{commit}" || { echo "snapshot commit ${commit} not found" >&2; exit 1; }

if [ "$mode" = "dry" ]; then
  tree="$(mktemp -d)"
  trap 'rm -rf "$tree"' EXIT
else
  if [ -e "$out" ] && [ -n "$(ls -A "$out" 2>/dev/null)" ]; then echo "--out must be empty or absent" >&2; exit 1; fi
  mkdir -p "$out"
  tree="$(cd "$out" && pwd)"
fi

# 1. The pinned snapshot, committed files only.
git -C "$root" archive --format=tar "$commit" | tar -x -C "$tree"

# 2. Remove every _bmad* path and every product workflow.
find "$tree" -depth -name '_bmad*' -exec rm -rf {} +
rm -rf "$tree/.github/workflows"
mkdir -p "$tree/.github/workflows"

# 3. The harness (sources only: no .state/, .work/, node_modules/, no workflows/ copy).
mkdir -p "$tree/$harness_dir"
for item in config.json README.md .gitignore lib scripts test; do
  cp -R "$here/$item" "$tree/$harness_dir/"
done
for wf in v2-sync.yml v2-scheduler.yml v2-ops.yml; do
  cp "$here/workflows/$wf" "$tree/.github/workflows/$wf"
done

# 4. Checks: exactly the three v2 workflows; no _bmad*; no local env files or V1 harness.
workflows="$(cd "$tree/.github/workflows" && ls -A | sort | tr '\n' ' ')"
expected="v2-ops.yml v2-scheduler.yml v2-sync.yml "
fail=0
[ "$workflows" = "$expected" ] || { echo "FAIL: .github/workflows holds: $workflows" >&2; fail=1; }
bmad="$(find "$tree" -name '_bmad*' | wc -l | tr -d ' ')"
[ "$bmad" = "0" ] || { echo "FAIL: $bmad _bmad* path(s) in the tree" >&2; fail=1; }
envs="$(find "$tree" -name '.env*' ! -name '.env.example' | wc -l | tr -d ' ')"
[ "$envs" = "0" ] || { echo "FAIL: $envs .env file(s) in the tree" >&2; fail=1; }
[ ! -e "$tree/$harness_dir/.state" ] && [ ! -e "$tree/$harness_dir/.work" ] || { echo "FAIL: harness state copied" >&2; fail=1; }
[ "$fail" = "0" ] || exit 1

files="$(cd "$tree" && find . -type f | wc -l | tr -d ' ')"
echo "snapshot of ${commit:0:7}: ${files} files"
echo ".github/workflows: ${workflows}"
echo "_bmad* paths: ${bmad}"
echo "harness: $harness_dir/ ($(cd "$tree/$harness_dir" && find . -type f | wc -l | tr -d ' ') files)"

if [ "$mode" = "dry" ]; then
  echo "dry run: tree checked and deleted"
  exit 0
fi

# 5. A git repository: main = the tree; state = orphan branch with the desired state.
git -C "$tree" init -q -b main
git -C "$tree" add -A
git -C "$tree" commit -q -m "v2 scratch snapshot of ${commit:0:7} with the V2 harness"
git -C "$tree" checkout -q --orphan state
git -C "$tree" rm -rq --cached .
git -C "$tree" clean -fdxq
printf '{\n  "contentVersion": 0,\n  "omit": [],\n  "raisedAtMs": null,\n  "attemptId": null\n}\n' > "$tree/desired.json"
: > "$tree/ledger.jsonl"
git -C "$tree" add desired.json ledger.jsonl
git -C "$tree" commit -q -m "v2 state: desired cv=0, empty ledger"
git -C "$tree" checkout -q main
echo "repository ready at $tree (branches: main, state). Not pushed."
echo "After the Owner authorizes the push: git -C \"$tree\" push <scratch remote> main state"
