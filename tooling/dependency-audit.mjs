// Dependency audit gate (AD-20, NFR-SEC-4, story 1.9). Run with `pnpm audit:deps`.
// Audits the production graph (`pnpm audit --prod`) and the full graph
// (`pnpm audit`), then applies one blocking rule: an advisory blocks when it is
// critical AND in the production graph AND (a fix exists OR no unexpired
// allowlist entry covers it). Every other advisory is a non-blocking review
// finding, printed as a `::warning` and written to the job summary, and handled
// through docs/dependency-review.md. Needs network access to the registry.
// Fails closed: a registry error, unparsable output or a malformed allowlist
// fails the gate.
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const ALLOWLIST_FILE = "tooling/dependency-audit-allowlist.json";

const SEVERITIES = new Set(["info", "low", "moderate", "high", "critical"]);
// npm's advisory format writes "<0.0.0" when no patched version exists.
const NO_FIX = "<0.0.0";
const ALLOWLIST_KEYS = ["ghsa", "package", "reason", "added", "expires"];
const GHSA = /^GHSA(-[23456789cfghjmpqrvwx]{4}){3}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export class AuditError extends Error {}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isIsoDate(value) {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/**
 * Parses and validates one `pnpm audit --json` report.
 * @param {string} text the command's stdout
 * @param {string} label which audit, for messages
 * @param {string} [stderr] the command's stderr, quoted when stdout is not JSON
 * @returns {Map<string, object>} advisories keyed by `<GHSA id> <package>`
 */
export function parseAuditReport(text, label, stderr = "") {
  let report;
  try {
    report = JSON.parse(text);
  } catch {
    const first =
      `${text}\n${stderr}`
        .split("\n")
        .map((line) => line.trim())
        .find(Boolean) ?? "(empty output)";
    throw new AuditError(
      `${label}: output is not JSON: ${first.slice(0, 200)}`,
    );
  }
  if (!isPlainObject(report)) {
    throw new AuditError(`${label}: report is not a JSON object`);
  }
  if (report.error !== undefined) {
    const { code, summary, message } = isPlainObject(report.error)
      ? report.error
      : { message: String(report.error) };
    const detail = [code, summary ?? message].filter(Boolean).join(": ");
    throw new AuditError(`${label}: registry error: ${detail || "unknown"}`);
  }
  if (!isPlainObject(report.advisories) || !isPlainObject(report.metadata)) {
    throw new AuditError(
      `${label}: report has no "advisories" and "metadata" objects`,
    );
  }

  const advisories = new Map();
  for (const [key, advisory] of Object.entries(report.advisories)) {
    const valid =
      isPlainObject(advisory) &&
      typeof advisory.github_advisory_id === "string" &&
      typeof advisory.module_name === "string" &&
      typeof advisory.patched_versions === "string" &&
      SEVERITIES.has(advisory.severity) &&
      Array.isArray(advisory.findings);
    if (!valid) {
      throw new AuditError(`${label}: advisory ${key} has an unexpected shape`);
    }
    // One GHSA can cover several packages, so the key includes the package.
    advisories.set(
      `${advisory.github_advisory_id} ${advisory.module_name}`,
      advisory,
    );
  }
  return advisories;
}

/**
 * Validates the allowlist. Every entry needs exactly `ghsa`, `package`,
 * `reason`, `added` and `expires` (ISO dates, `expires` not before `added`).
 * @param {unknown} data the parsed allowlist file
 * @returns {{ ghsa: string, package: string, reason: string, added: string, expires: string }[]}
 */
export function validateAllowlist(data) {
  if (!Array.isArray(data)) {
    throw new AuditError(`${ALLOWLIST_FILE}: must be a JSON array`);
  }
  const problems = [];
  const seen = new Set();
  data.forEach((entry, index) => {
    const where = `${ALLOWLIST_FILE}[${index}]`;
    if (!isPlainObject(entry)) {
      problems.push(`${where}: must be an object`);
      return;
    }
    const keys = Object.keys(entry);
    const missing = ALLOWLIST_KEYS.filter((key) => !keys.includes(key));
    const extra = keys.filter((key) => !ALLOWLIST_KEYS.includes(key));
    if (missing.length)
      problems.push(`${where}: missing ${missing.join(", ")}`);
    if (extra.length) problems.push(`${where}: unknown ${extra.join(", ")}`);
    for (const key of ALLOWLIST_KEYS) {
      if (
        key in entry &&
        (typeof entry[key] !== "string" || !entry[key].trim())
      ) {
        problems.push(`${where}: ${key} must be a non-empty string`);
      }
    }
    if (typeof entry.ghsa === "string" && !GHSA.test(entry.ghsa)) {
      problems.push(`${where}: ghsa must look like GHSA-xxxx-xxxx-xxxx`);
    }
    for (const key of ["added", "expires"]) {
      if (typeof entry[key] === "string" && !isIsoDate(entry[key])) {
        problems.push(`${where}: ${key} must be a YYYY-MM-DD date`);
      }
    }
    if (
      isIsoDate(entry.added) &&
      isIsoDate(entry.expires) &&
      entry.expires < entry.added
    ) {
      problems.push(`${where}: expires is before added`);
    }
    const id = `${entry.ghsa} ${entry.package}`;
    if (seen.has(id)) problems.push(`${where}: duplicate entry for ${id}`);
    seen.add(id);
  });
  if (problems.length) {
    throw new AuditError(`Malformed allowlist:\n  ${problems.join("\n  ")}`);
  }
  return data;
}

// Shortest first, so the printed path is the most direct one and stable.
function findingPaths(advisory) {
  const paths = advisory.findings.flatMap((finding) =>
    Array.isArray(finding?.paths) ? finding.paths : [],
  );
  return [...new Set(paths)].sort(
    (a, b) => a.length - b.length || a.localeCompare(b),
  );
}

function versions(advisory) {
  const found = advisory.findings
    .map((finding) => finding?.version)
    .filter((version) => typeof version === "string");
  return [...new Set(found)].join(", ") || "unknown version";
}

/**
 * Applies the blocking rule. Pure: no I/O.
 * @param {Map<string, object>} prod advisories of `pnpm audit --prod`
 * @param {Map<string, object>} full advisories of `pnpm audit`
 * @param {ReturnType<typeof validateAllowlist>} allowlist validated entries
 * @param {string} today YYYY-MM-DD; an entry with `expires` before it is expired
 * @returns {{ blocking: object[], review: object[] }} findings, each with
 *   `ghsa`, `package`, `severity`, `production`, `fix`, `versions`, `paths`,
 *   `title`, `url` and a human-readable `reason`
 */
export function classifyAdvisories(prod, full, allowlist, today) {
  const blocking = [];
  const review = [];
  const all = new Map([...full, ...prod]);

  for (const [key, advisory] of all) {
    const ghsa = advisory.github_advisory_id;
    const production = prod.has(key);
    const source = production ? prod.get(key) : advisory;
    const fix =
      advisory.patched_versions.trim() === NO_FIX
        ? null
        : advisory.patched_versions;
    const entry = allowlist.find(
      (item) => item.ghsa === ghsa && item.package === advisory.module_name,
    );
    const expired = entry ? entry.expires < today : false;
    const finding = {
      ghsa,
      package: advisory.module_name,
      severity: advisory.severity,
      production,
      fix,
      versions: versions(source),
      paths: findingPaths(source),
      title: typeof advisory.title === "string" ? advisory.title : "",
      url: typeof advisory.url === "string" ? advisory.url : "",
    };

    if (advisory.severity === "critical" && production) {
      if (fix !== null) {
        blocking.push({
          ...finding,
          reason: `a fix exists (${fix})${entry ? "; the allowlist entry is ignored because a fix exists" : ""}`,
        });
      } else if (!entry) {
        blocking.push({
          ...finding,
          reason: "no fix exists and no allowlist entry covers it",
        });
      } else if (expired) {
        blocking.push({
          ...finding,
          reason: `no fix exists and the allowlist entry expired on ${entry.expires}`,
        });
      } else {
        review.push({
          ...finding,
          reason: `allowlisted until ${entry.expires}, no fix exists: ${entry.reason}`,
        });
      }
      continue;
    }

    review.push({
      ...finding,
      reason: production
        ? `${advisory.severity}, below the blocking severity`
        : "development dependency only",
    });
  }

  const order = (a, b) =>
    a.package.localeCompare(b.package) || a.ghsa.localeCompare(b.ghsa);
  return { blocking: blocking.sort(order), review: review.sort(order) };
}

function describe(finding) {
  const scope = finding.production ? "production" : "dev-only";
  const [first, ...rest] = finding.paths;
  const via = first
    ? ` via ${first}${rest.length ? ` (+${rest.length} more)` : ""}`
    : "";
  return `${finding.ghsa} ${finding.severity} ${finding.package}@${finding.versions} (${scope})${via}: ${finding.reason}`;
}

const annotate = (message) =>
  message.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");

function summaryCell(text) {
  return String(text).replace(/\|/g, "\\|").replace(/\n/g, " ");
}

function summaryMarkdown({ blocking, review }) {
  const header =
    "| Advisory | Severity | Package | Graph | Fix | Reason |\n|---|---|---|---|---|---|";
  const row = (finding) =>
    `| [${finding.ghsa}](${finding.url}) | ${finding.severity} | ${summaryCell(`${finding.package}@${finding.versions}`)} | ${finding.production ? "production" : "dev-only"} | ${summaryCell(finding.fix ?? "none")} | ${summaryCell(finding.reason)} |`;
  const lines = ["## Dependency audit", ""];
  if (blocking.length) {
    lines.push(`### Blocking (${blocking.length})`, "", header);
    lines.push(...blocking.map(row), "");
  }
  if (review.length) {
    lines.push(
      `### Review findings (${review.length}, non-blocking)`,
      "",
      "Handle each through docs/dependency-review.md.",
      "",
      header,
    );
    lines.push(...review.map(row), "");
  }
  if (!blocking.length && !review.length) lines.push("No advisories.", "");
  return `${lines.join("\n")}\n`;
}

function runAudit(args, label) {
  const result = spawnSync("pnpm", ["audit", ...args, "--json"], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 300_000,
  });
  if (result.error) {
    throw new AuditError(
      `${label}: could not run pnpm: ${result.error.message}`,
    );
  }
  // pnpm exits 1 whenever it finds an advisory, so the JSON is classified and
  // the exit code only has to be 0 or 1.
  if (result.status !== 0 && result.status !== 1) {
    const detail = (result.stderr || result.stdout || "").trim().split("\n")[0];
    throw new AuditError(
      `${label}: pnpm exited with ${result.status ?? result.signal}${detail ? `: ${detail.slice(0, 200)}` : ""}`,
    );
  }
  return parseAuditReport(result.stdout, label, result.stderr);
}

function readAllowlist() {
  const file = path.join(ROOT, ALLOWLIST_FILE);
  let data;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new AuditError(`${ALLOWLIST_FILE}: cannot read: ${error.message}`);
  }
  return validateAllowlist(data);
}

function main() {
  let result;
  try {
    const allowlist = readAllowlist();
    const prod = runAudit(["--prod"], "pnpm audit --prod");
    const full = runAudit([], "pnpm audit");
    const today = new Date().toISOString().slice(0, 10);
    result = classifyAdvisories(prod, full, allowlist, today);
  } catch (error) {
    // Messages only: a registry failure is not a crash, so no stack dump.
    const message = error instanceof AuditError ? error.message : String(error);
    console.error(`Dependency audit failed closed: ${message}`);
    process.exit(1);
  }

  for (const finding of result.review) {
    console.log(
      `::warning title=Dependency review finding::${annotate(describe(finding))}`,
    );
  }
  for (const finding of result.blocking) {
    console.error(`BLOCKING ${describe(finding)}`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summaryMarkdown(result));
  }

  if (result.blocking.length) {
    console.error(
      `Dependency audit failed: ${result.blocking.length} blocking advisor${result.blocking.length === 1 ? "y" : "ies"} (critical, production graph). See docs/dependency-review.md.`,
    );
    process.exit(1);
  }
  console.log(
    `Dependency audit passed: no blocking advisory; ${result.review.length} review finding${result.review.length === 1 ? "" : "s"}${result.review.length ? " (see docs/dependency-review.md)" : ""}.`,
  );
}

// Compare realpaths: import.meta.url is already resolved, argv[1] may be a
// symlink, and a mismatch would skip main() and let the gate pass silently.
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === realpathSync(process.argv[1])
) {
  main();
}
