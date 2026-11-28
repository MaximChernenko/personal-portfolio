// Docs-only classification for the CI browser job (story 6.9, Owner Decision
// D3). `node tooling/ci-scope.mjs` prints `docs-only` on its first line when
// every path a pull request adds, modifies or deletes is an allowlisted
// Markdown file, and `full` otherwise; the lines after it say why. It fails
// closed: no merge commit, a git error, an empty diff or an unknown status
// all print `full`. The workflow consults it on pull requests only; a push to
// `main` always runs the full job.
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Markdown outside the code and tooling trees. No build, test or browser
// step reads it; the Tokens job reads DESIGN.md and still runs on every PR.
const DENIED_ROOTS = ["apps/", "packages/", "e2e/", "tooling/", ".github/"];
// Added, modified, deleted. With --no-renames a rename is a delete plus an
// add; anything else (type change, copy, unmerged, unknown) is not docs-only.
const KNOWN_STATUSES = new Set(["A", "M", "D"]);

/** Whether a repository-relative path may change without the browser job. */
export function isAllowlisted(file) {
  return (
    typeof file === "string" &&
    file.endsWith(".md") &&
    !DENIED_ROOTS.some((root) => file.startsWith(root))
  );
}

/**
 * Classifies a diff.
 * @param {{ status: string, path: string }[]} entries one per changed path
 * @returns {{ scope: "docs-only" | "full", reason: string }}
 */
export function classify(entries) {
  if (!Array.isArray(entries) || entries.length === 0) {
    return { scope: "full", reason: "no changed paths found" };
  }
  for (const { status, path } of entries) {
    if (!KNOWN_STATUSES.has(status)) {
      return {
        scope: "full",
        reason: `unknown status ${JSON.stringify(status)} for ${JSON.stringify(path)}`,
      };
    }
    if (!isAllowlisted(path)) {
      return {
        scope: "full",
        reason: `not an allowlisted .md file: ${JSON.stringify(path)}`,
      };
    }
  }
  return {
    scope: "docs-only",
    reason: `${entries.length} allowlisted .md file(s) only`,
  };
}

/**
 * Parses `git diff --name-status --no-renames -z` output: a NUL-separated
 * status, path, status, path... list. Throws on anything else.
 */
export function parseNameStatus(output) {
  const fields = output.split("\0");
  if (fields.at(-1) === "") fields.pop();
  if (fields.length % 2 !== 0) {
    throw new Error("git diff output is not status and path pairs");
  }
  const entries = [];
  for (let i = 0; i < fields.length; i += 2) {
    entries.push({ status: fields[i], path: fields[i + 1] });
  }
  return entries;
}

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
 * @returns {{ scope: "docs-only" | "full", reason: string, paths: string[] }}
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
    const entries = parseNameStatus(
      git(["diff", "--name-status", "--no-renames", "-z", "HEAD^1", "HEAD"]),
    );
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
  if (scope === "docs-only") {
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
