// Change-scope classification for CI (story 6.9 D3, extended by the CI
// performance initiative, 2026-12-02). `node tooling/ci-scope.mjs` prints the
// scope of a pull request's merge commit on its first line, the reason on the
// second, and, for a narrowed scope, the changed paths as JSON strings:
//
// - `docs-only`: only allowlisted Markdown. Format and the always-on jobs run.
// - `backend`: `apps/api/` (plus docs). No site build checks, no Firefox or
//   WebKit browser jobs; the Chromium browser job still runs, because the CMS
//   specs run the built CMS on the API's test server (story 8.1).
// - `frontend`: the site, CMS, public UI and e2e. No PostgreSQL integration
//   suite (the CMS specs bring their own PostgreSQL in the Chromium job).
// - `full`: everything else, or both backend and frontend paths.
//
// It fails closed: no merge commit, a git error, an empty diff, an unknown
// status, anything but a regular file on either side (a symlink, a submodule,
// another mode), a case-variant lookalike of a listed root, or any path outside
// the lists below prints `full`. The workflow's `scope` job treats a crash or
// any other output as `full` too, and a push to `main` never consults it. The lists are path rules, not a dependency graph:
// a change that makes one unit depend on another at build or test time (for
// example e2e starting the API, or the API reading a site file) must update
// them in the same PR. The tripwires in ci-scope.test.mjs catch the known
// patterns only; they do not prove that no other indirect dependency exists.
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Every verdict, narrowest first. Anything else means `full`. */
export const SCOPES = ["docs-only", "backend", "frontend", "full"];

// Markdown outside the code and tooling trees. No build, test or browser
// step reads it; Prettier formats some of it, so the format check still runs.
const DENIED_ROOTS = ["apps/", "packages/", "e2e/", "tooling/", ".github/"];

// Read by more than one side, so a change runs everything. API unit and
// integration tests read the site's fixture export (project render model).
// The API serves the CMS export: its loader and the build test that runs it
// on a fresh apps/cms build (story 4.1) run in every scope that builds.
const SHARED_ROOTS = [
  "packages/contracts/",
  "apps/site/fixtures/",
  "apps/api/build-tests/",
  "apps/api/src/adapters/http/cms-static.ts",
];
const BACKEND_ROOTS = ["apps/api/"];
const FRONTEND_ROOTS = [
  "apps/site/",
  "apps/cms/",
  "packages/public-ui/",
  "e2e/",
];
const FRONTEND_FILES = ["playwright.config.ts", ".browserslistrc"];

// Added, modified, deleted. With --no-renames a rename is a delete plus an
// add; anything else (type change, copy, unmerged, unknown) runs everything.
const KNOWN_STATUSES = new Set(["A", "M", "D"]);

// Git modes of a regular file, and of the missing side of an add or delete.
// A symlink (120000), a submodule (160000) or anything else runs everything.
const REGULAR_MODES = new Set(["100644", "100755"]);
const ABSENT_MODE = "000000";

// Every listed root and file. A path matching one only when case is ignored
// (`APPS/API/x.md`, `apps/site/Fixtures/x.json`) runs everything: git and
// Linux keep it apart, but a case-insensitive checkout would not.
const LISTED_PREFIXES = [
  ...DENIED_ROOTS,
  ...SHARED_ROOTS,
  ...BACKEND_ROOTS,
  ...FRONTEND_ROOTS,
  ...FRONTEND_FILES,
];

function isCaseLookalike(file) {
  const lower = file.toLowerCase();
  return LISTED_PREFIXES.some(
    (prefix) =>
      lower.startsWith(prefix.toLowerCase()) && !file.startsWith(prefix),
  );
}

/** Whether a repository-relative path may change without any code check. */
export function isAllowlisted(file) {
  return (
    typeof file === "string" &&
    file.endsWith(".md") &&
    !isCaseLookalike(file) &&
    !DENIED_ROOTS.some((root) => file.startsWith(root))
  );
}

/**
 * The area one path belongs to.
 * @param {string} file repository-relative path
 * @returns {"docs" | "backend" | "frontend" | "full"}
 */
export function areaOf(file) {
  if (typeof file !== "string" || file === "") return "full";
  if (isCaseLookalike(file)) return "full";
  if (isAllowlisted(file)) return "docs";
  const under = (roots) => roots.some((root) => file.startsWith(root));
  if (under(SHARED_ROOTS)) return "full";
  if (under(BACKEND_ROOTS)) return "backend";
  if (under(FRONTEND_ROOTS) || FRONTEND_FILES.includes(file)) return "frontend";
  return "full";
}

/**
 * Whether an entry's old and new git modes are a regular file on each side
 * its status says exists, and absent on the other.
 */
function hasRegularModes({ status, oldMode, newMode }) {
  const regular = (mode) => REGULAR_MODES.has(mode);
  if (status === "A") return oldMode === ABSENT_MODE && regular(newMode);
  if (status === "D") return regular(oldMode) && newMode === ABSENT_MODE;
  return regular(oldMode) && regular(newMode);
}

/**
 * Classifies a diff.
 * @param {{ status: string, path: string, oldMode: string, newMode: string }[]} entries
 *   one per changed path, with the git modes before and after
 * @returns {{ scope: "docs-only" | "backend" | "frontend" | "full", reason: string }}
 */
export function classify(entries) {
  if (!Array.isArray(entries) || entries.length === 0) {
    return { scope: "full", reason: "no changed paths found" };
  }
  const areas = new Set();
  for (const entry of entries) {
    const { status, path } = entry;
    if (!KNOWN_STATUSES.has(status)) {
      return {
        scope: "full",
        reason: `unknown status ${JSON.stringify(status)} for ${JSON.stringify(path)}`,
      };
    }
    if (!hasRegularModes(entry)) {
      return {
        scope: "full",
        reason: `not a regular file (mode ${JSON.stringify(entry.oldMode)} to ${JSON.stringify(entry.newMode)}): ${JSON.stringify(path)}`,
      };
    }
    const area = areaOf(path);
    if (area === "full") {
      return {
        scope: "full",
        reason: `not a docs, backend or frontend path: ${JSON.stringify(path)}`,
      };
    }
    areas.add(area);
  }
  const n = entries.length;
  if (areas.has("backend") && areas.has("frontend")) {
    return { scope: "full", reason: `${n} file(s): backend and frontend` };
  }
  if (areas.has("backend")) {
    return { scope: "backend", reason: `${n} file(s): backend and docs only` };
  }
  if (areas.has("frontend")) {
    return {
      scope: "frontend",
      reason: `${n} file(s): frontend and docs only`,
    };
  }
  return { scope: "docs-only", reason: `${n} allowlisted .md file(s) only` };
}

// `:<old mode> <new mode> <old blob> <new blob> <status>`. A rename or copy
// carries a score and two paths; with --no-renames it cannot occur, and if it
// did the line would not match and the parse would throw.
const RAW_META = /^:([0-7]{6}) ([0-7]{6}) [0-9a-f]+ [0-9a-f]+ ([A-Z])$/;

/**
 * Parses `git diff --raw --no-renames --no-abbrev -z` output: a NUL-separated
 * metadata, path, metadata, path... list. Throws on anything else.
 */
export function parseRaw(output) {
  const fields = output.split("\0");
  if (fields.at(-1) === "") fields.pop();
  if (fields.length % 2 !== 0) {
    throw new Error("git diff output is not metadata and path pairs");
  }
  const entries = [];
  for (let i = 0; i < fields.length; i += 2) {
    const meta = RAW_META.exec(fields[i]);
    if (!meta) {
      throw new Error(`unexpected git diff line ${JSON.stringify(fields[i])}`);
    }
    const [, oldMode, newMode, status] = meta;
    entries.push({ status, path: fields[i + 1], oldMode, newMode });
  }
  return entries;
}

/** The diff `scopeOfHead` classifies: the merge commit against its base. */
export const RAW_DIFF_ARGS = [
  "diff",
  "--raw",
  "--no-renames",
  "--no-abbrev",
  "-z",
  "HEAD^1",
  "HEAD",
];

function runGit(args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

/**
 * Classifies the checked-out pull request merge commit against its base
 * (first parent). Never throws: any failure is `full`.
 * @param {(args: string[]) => string} git runs git and returns its stdout
 * @returns {{ scope: string, reason: string, paths: string[] }}
 */
export function scopeOfHead(git = runGit) {
  try {
    const parents = git(["rev-list", "--parents", "-n", "1", "HEAD"])
      .trim()
      .split(/\s+/)
      .slice(1);
    if (parents.length !== 2) {
      return {
        scope: "full",
        reason: `HEAD has ${parents.length} parent(s), not a merge commit`,
        paths: [],
      };
    }
    const entries = parseRaw(git(RAW_DIFF_ARGS));
    return { ...classify(entries), paths: entries.map((e) => e.path) };
  } catch (error) {
    const message = String(error?.message ?? error).split("\n")[0];
    return { scope: "full", reason: `detection failed: ${message}`, paths: [] };
  }
}

function main() {
  const { scope, reason, paths } = scopeOfHead();
  console.log(scope);
  console.log(reason);
  // JSON strings, so a control character in a path cannot break the summary.
  if (scope !== "full") {
    for (const file of paths) console.log(JSON.stringify(file));
  }
}

// Compare realpaths: import.meta.url is already resolved, argv[1] may be a
// symlink (see check-workflows.mjs).
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === realpathSync(process.argv[1])
) {
  main();
}
