// Workflow-hardening check (AD-20, AD-22). Run with `pnpm check:workflows`.
// Checks every .github/workflows/*.yml (and *.yaml) file against five rules and
// prints one `<file>: <rule>` line per violation. Exits 1 if any are found.
import { readdirSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

export const RULES = {
  unpinnedAction: "action-not-pinned-to-commit-sha",
  pullRequestTarget: "pull-request-target-trigger",
  uploadArtifact: "upload-artifact-action",
  cache: "cache-other-than-dependencies",
  telemetry: "next-telemetry-not-disabled",
};

const FULL_SHA = /@[0-9a-f]{40}$/;
const DEPENDENCY_CACHES = new Set(["npm", "pnpm"]);

function actionName(uses) {
  return uses.split("@")[0].toLowerCase();
}

function isPinned(uses) {
  if (uses.startsWith("./")) return true; // local action in this repository
  if (uses.startsWith("docker://")) return /@sha256:[0-9a-f]{64}$/.test(uses);
  return FULL_SHA.test(uses);
}

function triggers(on) {
  if (typeof on === "string") return [on];
  if (Array.isArray(on)) return on;
  if (on && typeof on === "object") return Object.keys(on);
  return [];
}

// Every `uses:` in the workflow: job-level (reusable workflows) and step-level.
function usesEntries(workflow) {
  const entries = [];
  for (const [jobId, job] of Object.entries(workflow.jobs ?? {})) {
    if (!job || typeof job !== "object") continue;
    if (typeof job.uses === "string") entries.push({ jobId, uses: job.uses });
    for (const step of job.steps ?? []) {
      if (step && typeof step.uses === "string") {
        entries.push({ jobId, uses: step.uses, with: step.with });
      }
    }
  }
  return entries;
}

/**
 * Checks one workflow's YAML text.
 * @param {string} text workflow file content
 * @returns {{ rule: string, detail: string }[]} violations, empty when clean
 */
export function checkWorkflow(text) {
  let workflow;
  try {
    workflow = parse(text);
  } catch (error) {
    return [{ rule: "invalid-yaml", detail: error.message.split("\n")[0] }];
  }
  if (!workflow || typeof workflow !== "object") {
    return [{ rule: "invalid-yaml", detail: "not a mapping" }];
  }

  const violations = [];
  const add = (rule, detail) => violations.push({ rule, detail });

  if (triggers(workflow.on).includes("pull_request_target")) {
    add(RULES.pullRequestTarget, "on: pull_request_target");
  }

  const telemetry = workflow.env?.NEXT_TELEMETRY_DISABLED;
  if (telemetry === undefined || String(telemetry) !== "1") {
    add(
      RULES.telemetry,
      "workflow-level env NEXT_TELEMETRY_DISABLED must be 1",
    );
  }

  for (const entry of usesEntries(workflow)) {
    const where = `${entry.uses} in job "${entry.jobId}"`;
    const name = actionName(entry.uses);
    if (!isPinned(entry.uses)) add(RULES.unpinnedAction, where);
    if (name === "actions/upload-artifact") add(RULES.uploadArtifact, where);
    if (name === "actions/cache" || name.startsWith("actions/cache/")) {
      add(RULES.cache, where);
    }
    if (name === "actions/setup-node" && entry.with?.cache !== undefined) {
      const cache = String(entry.with.cache);
      if (!DEPENDENCY_CACHES.has(cache)) {
        add(RULES.cache, `${where} sets cache: ${cache}`);
      }
    }
  }

  return violations;
}

/**
 * Checks every workflow file in a directory.
 * @param {string} dir directory holding workflow files
 * @param {string} root path the printed file names are relative to
 * @returns {string[]} `<file>: <rule>` lines, empty when clean
 */
export function checkWorkflowDir(dir, root = process.cwd()) {
  let names;
  try {
    names = readdirSync(dir).filter((name) => /\.ya?ml$/.test(name));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  return names.sort().flatMap((name) => {
    const file = path.join(dir, name);
    const shown = path.relative(root, file).split(path.sep).join("/");
    return checkWorkflow(readFileSync(file, "utf8")).map(
      ({ rule, detail }) => `${shown}: ${rule} (${detail})`,
    );
  });
}

function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const lines = checkWorkflowDir(path.join(root, ".github", "workflows"), root);
  if (lines.length > 0) {
    for (const line of lines) console.error(line);
    process.exit(1);
  }
  console.log("Workflow check passed.");
}

// Compare realpaths: import.meta.url is already resolved, argv[1] may be a
// symlink, and a mismatch would skip main() and let the gate pass silently.
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === realpathSync(process.argv[1])
) {
  main();
}
