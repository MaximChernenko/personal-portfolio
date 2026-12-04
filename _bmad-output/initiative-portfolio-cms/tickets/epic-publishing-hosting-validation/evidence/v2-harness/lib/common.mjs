// Shared helpers for the V2 harness (disposable spike code, ticket 2). Paths
// are resolved from this file, so the same scripts work in the product repo
// (under _bmad-output/…/evidence/v2-harness/) and in the scratch repository
// snapshot (under v2-harness/).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const HARNESS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const STATE_DIR = path.join(HARNESS, ".state"); // gitignored: identifiers, downloads
export const WORK_DIR = path.join(HARNESS, ".work"); // gitignored: generated exports, copies of out/

let cachedConfig;
/** The one configuration every script reads (versions, caps, cron, reserve). */
export function config() {
  cachedConfig ??= JSON.parse(fs.readFileSync(path.join(HARNESS, "config.json"), "utf8"));
  return cachedConfig;
}

/** The monorepo root: the nearest ancestor holding pnpm-workspace.yaml. */
export function repoRoot(from = HARNESS) {
  let dir = from;
  for (;;) {
    if (fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) throw new Error("pnpm-workspace.yaml not found above the harness");
    dir = parent;
  }
}

export function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
}

export function appendJsonl(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(value) + "\n");
}

export function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

/** Writes `name=value` to $GITHUB_OUTPUT when it exists (GitHub Actions). */
export function setOutput(name, value) {
  const file = process.env.GITHUB_OUTPUT;
  if (file) fs.appendFileSync(file, `${name}=${value}\n`);
}

/** Appends Markdown to the job summary when it exists. */
export function summary(markdown) {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) fs.appendFileSync(file, markdown + "\n");
}

/** Every file under `dir`, as paths relative to it, sorted. */
export function walk(dir, base = dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full, base));
    else if (entry.isFile()) files.push(path.relative(base, full));
  }
  return files.sort();
}

/**
 * A redactor that replaces each given secret value (identifier, hostname,
 * token) with its placeholder, longest first, so a production hostname that
 * is a suffix of a per-deployment hostname is never half-replaced.
 */
export function redactor(pairs) {
  const sorted = pairs.filter(([value]) => value).sort((a, b) => b[0].length - a[0].length);
  return (text) => {
    let out = String(text);
    for (const [value, placeholder] of sorted) out = out.split(value).join(placeholder);
    return out;
  };
}

export const isFullSha = (value) => typeof value === "string" && /^[0-9a-f]{40}$/.test(value);

/** `true` when the module at `metaUrl` is the script node was started with. */
export function isMain(metaUrl) {
  return Boolean(process.argv[1]) && fs.realpathSync(fileURLToPath(metaUrl)) === fs.realpathSync(path.resolve(process.argv[1]));
}

/** chronyc's offset of the system clock from NTP (s), where chronyc exists; else null. */
export function clockOffset() {
  const res = spawnSync("chronyc", ["tracking"], { encoding: "utf8" });
  if (res.status !== 0) return null;
  const m = /System time\s*:\s*([\d.]+) seconds (fast|slow)/.exec(res.stdout);
  return m ? { seconds: Number(m[1]) * (m[2] === "fast" ? 1 : -1), source: "chronyc tracking" } : null;
}
