// Workflow-hardening check (AD-20, AD-22). Run with `pnpm check:workflows`.
// Checks every .github/workflows/*.yml (and *.yaml) file against the rules
// below and prints one `<file>: <rule>` line per violation. Exits 1 if any
// are found.
//
// `actions/upload-artifact` is refused unless it uploads one encrypted `.gpg`
// file with `retention-days: 1` (story 9.15).
//
// The cloud-credential rules (story 4.1) keep dependency and repository code
// away from deploy credentials: `id-token: write` is granted per job, never
// workflow-wide; once a job has obtained a cloud credential it checks out
// nothing and runs no package manager or image build; and a job in a
// deployment environment that can obtain one checks out nothing at all.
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
  idTokenWorkflowLevel: "id-token-write-at-workflow-level",
  checkoutAfterCredential: "checkout-after-cloud-credential",
  codeAfterCredential: "repository-code-after-cloud-credential",
  environmentJobChecksOut: "environment-credential-job-checks-out",
};

// Actions that turn the job's OIDC token into a cloud credential.
const CLOUD_AUTH_ACTIONS = new Set([
  "google-github-actions/auth",
  "aws-actions/configure-aws-credentials",
  "azure/login",
]);
// Commands that run dependency or repository code on the runner.
const RUNS_REPOSITORY_CODE =
  /(^|[\s;&|(])(pnpm|npm|npx|yarn|corepack|bun)(\s|$)|docker\s+(buildx\s+)?build\b/m;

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
    if (name === "actions/upload-artifact" && !isEncryptedOneDayUpload(entry)) {
      add(RULES.uploadArtifact, where);
    }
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

  if (grantsIdToken(workflow.permissions)) {
    add(RULES.idTokenWorkflowLevel, "workflow-level permissions");
  }
  for (const [jobId, job] of Object.entries(workflow.jobs ?? {})) {
    if (job && typeof job === "object") checkCredentialJob(jobId, job, add);
  }

  return violations;
}

// The one artifact a workflow may upload (story 9.15, AD-22, Owner Decision
// 2026-12-10: the repository is public): a single encrypted `.gpg` file kept
// for 1 day. Anything else, including a directory or a glob, is refused.
function isEncryptedOneDayUpload(entry) {
  const upload = entry.with ?? {};
  return (
    String(upload["retention-days"]) === "1" &&
    typeof upload.path === "string" &&
    /^[^\n*?]+\.gpg$/.test(upload.path.trim())
  );
}

function grantsIdToken(permissions) {
  if (permissions === "write-all") return true;
  return (
    typeof permissions === "object" &&
    permissions !== null &&
    permissions["id-token"] === "write"
  );
}

/** The cloud-credential rules for one job. */
function checkCredentialJob(jobId, job, add) {
  const steps = (job.steps ?? []).filter((s) => s && typeof s === "object");
  const isCheckout = (step) =>
    typeof step.uses === "string" &&
    actionName(step.uses) === "actions/checkout";
  if (job.environment !== undefined && grantsIdToken(job.permissions)) {
    for (const step of steps.filter(isCheckout)) {
      add(RULES.environmentJobChecksOut, `${step.uses} in job "${jobId}"`);
    }
  }
  const auth = steps.findIndex(
    (step) =>
      typeof step.uses === "string" &&
      CLOUD_AUTH_ACTIONS.has(actionName(step.uses)),
  );
  if (auth === -1) return;
  for (const step of steps.slice(auth + 1)) {
    const where = `step "${step.name ?? step.uses ?? "unnamed"}" in job "${jobId}"`;
    if (isCheckout(step)) add(RULES.checkoutAfterCredential, where);
    if (typeof step.run === "string" && RUNS_REPOSITORY_CODE.test(step.run)) {
      add(RULES.codeAfterCredential, where);
    }
  }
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
