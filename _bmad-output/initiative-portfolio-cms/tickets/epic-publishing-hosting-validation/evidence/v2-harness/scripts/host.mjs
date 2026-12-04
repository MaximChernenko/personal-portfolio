// V2 Cloudflare Pages driver for the scratch-repository workflows
// (disposable). Reads with the documented REST API
// (api.cloudflare.com/client/v4), deploys with the pinned wrangler CLI
// (Direct Upload). It never prints a token, the account id, the project name,
// a hostname or a deployment id: output uses placeholders (<site>,
// <deploy-cvN>), and GitHub masks the secret values in logs as a second line.
// Unredacted identifiers go only into short-retention artifacts of the
// private scratch repository (`list`), never into evidence.
//
// Environment: CF_ACCOUNT_ID, CF_PAGES_PROJECT, CF_API_TOKEN (the one token
// the calling job is allowed: observe for decide/list/check-readonly, deploy
// for deploy/rollback/delete-*), GH_TOKEN + GITHUB_REPOSITORY for the state
// branch and the compare API.
//
//   node host.mjs decide                     Decide job: desired (state branch) vs production → outputs
//   node host.mjs deploy --dir <out> --version <N> --commit <sha> [--hold <s>] --record <deploy.json>
//   node host.mjs list --out <deployments.json>
//   node host.mjs check-readonly            the observe token reads, and is refused on a write
//   node host.mjs rollback                  roll back to the previous production deployment
//   node host.mjs delete-superseded         delete every deployment but the canonical one, confirm via GET
//   node host.mjs delete-project
//   node host.mjs verify-revoked            DEPLOY_TOKEN and OBSERVE_TOKEN must both be refused (401)
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { ancestryFromCompare, commitMessage, decide, parseIdentity, prePromotion } from "../lib/check.mjs";
import { config, isFullSha, redactor, setOutput, summary, writeJson } from "../lib/common.mjs";

const cfg = config();
const API = cfg.host.apiBase;
const account = process.env.CF_ACCOUNT_ID ?? "";
const project = process.env.CF_PAGES_PROJECT ?? "";
let token = process.env.CF_API_TOKEN ?? "";

const knownIds = new Map(); // deployment id → placeholder
const redact = (text) =>
  redactor([
    [token, "<token>"],
    [account, "<account>"],
    ...[...knownIds].map(([id, p]) => [id, p]),
    ...[...knownIds].map(([id, p]) => [id.slice(0, 8), `${p}-short`]),
    [`${project}.pages.dev`, "<site>"],
    [project, "<project>"],
  ])(text).replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "<email>");

async function api(method, route, auth = token) {
  try {
    const res = await fetch(`${API}${route}`, { method, headers: { authorization: `Bearer ${auth}` } });
    const text = await res.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    return { status: res.status, body };
  } catch {
    return null;
  }
}
const errors = (r) => (r?.body?.errors ?? []).map((e) => `${e.code}: ${e.message}`).join("; ");
const projectRoute = () => `/accounts/${account}/pages/projects/${project}`;

function need(...names) {
  for (const n of names) if (!process.env[n]) throw new Error(`${n} is not set`);
}

async function readProduction(auth = token) {
  const res = await api("GET", projectRoute(), auth);
  return { identity: parseIdentity(res), canonicalId: res?.body?.result?.canonical_deployment?.id ?? null };
}

async function listDeployments() {
  // The list is paginated: read every page (result_info.total_pages), capped at 50.
  const list = [];
  for (let page = 1; page <= 50; page += 1) {
    const res = await api("GET", `${projectRoute()}/deployments?page=${page}`);
    if (res?.status !== 200) throw new Error(`deployments page ${page}: HTTP ${res?.status} ${redact(errors(res))}`);
    list.push(...res.body.result);
    const total = res.body.result_info?.total_pages;
    if (res.body.result.length === 0 || !total || page >= total) break;
  }
  // Oldest first, so a placeholder stays stable as deployments are added; a
  // version deployed twice (duplicate, restore after rollback) gets -2, -3, ….
  const used = new Set(knownIds.values());
  for (const d of [...list].sort((a, b) => Date.parse(a.created_on) - Date.parse(b.created_on))) {
    if (knownIds.has(d.id)) continue;
    const cv = /^cv=(\d+)$/.exec(d.deployment_trigger?.metadata?.commit_message ?? "")?.[1];
    const stem = `deploy-${cv ? `cv${cv}` : "unknown"}-${d.environment}`;
    let placeholder = `<${stem}>`;
    for (let k = 2; used.has(placeholder); k += 1) placeholder = `<${stem}-${k}>`;
    used.add(placeholder);
    knownIds.set(d.id, placeholder);
  }
  return list;
}

function gh(args) {
  const res = spawnSync("gh", args, { encoding: "utf8" });
  if (res.status !== 0) throw new Error(`gh ${args[0]} ${args[1] ?? ""} failed: ${res.stderr.trim().slice(0, 300)}`);
  return res.stdout;
}

/** Desired state at a state-branch commit: { version, omit, raisedAtMs, sha }. */
function readDesired(stateSha) {
  const repo = process.env.GITHUB_REPOSITORY;
  const branch = cfg.schedule.stateBranch;
  const sha = stateSha || gh(["api", `repos/${repo}/commits/${branch}`, "--jq", ".sha"]).trim();
  if (!isFullSha(sha)) throw new Error("state commit is not a full SHA");
  const content = gh(["api", `repos/${repo}/contents/desired.json?ref=${sha}`, "--jq", ".content"]);
  const desired = JSON.parse(Buffer.from(content, "base64").toString("utf8"));
  return { version: desired.contentVersion, omit: desired.omit ?? [], raisedAtMs: desired.raisedAtMs ?? null, sha };
}

/** Whether `base` is an ancestor of or equal to `head` (GitHub compare API), or null. */
function isAncestor(base, head) {
  try {
    const status = gh(["api", `repos/${process.env.GITHUB_REPOSITORY}/compare/${base}...${head}`, "--jq", ".status"]).trim();
    return ancestryFromCompare(status);
  } catch {
    return null;
  }
}

function wrangler(args) {
  const res = spawnSync("wrangler", args, {
    env: { ...process.env, CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account, WRANGLER_SEND_METRICS: "false", CI: "1" },
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  const combined = `${res.stderr}\n${res.stdout}`;
  // As in V1: a delegation of Pages commands to Workers is not the measured host.
  if (/Delegating to the latest version|now part of Cloudflare Workers/i.test(combined)) {
    throw new Error("wrangler delegated the Pages command to Workers; aborted");
  }
  return { status: res.status, output: redact(combined) };
}

const id = (identity) =>
  identity.readable ? (identity.empty ? "none" : `cv=${identity.version} @${identity.commit.slice(0, 7)}`) : `unreadable (${identity.reason})`;

const [cmd, ...rest] = process.argv.slice(2);
const { values } = parseArgs({
  args: rest,
  options: {
    dir: { type: "string" },
    version: { type: "string" },
    commit: { type: "string" },
    hold: { type: "string", default: "0" },
    record: { type: "string" },
    out: { type: "string" },
  },
});

if (cmd === "decide") {
  need("CF_ACCOUNT_ID", "CF_PAGES_PROJECT", "GITHUB_REPOSITORY");
  const startedMs = Date.now();
  const desired = readDesired(process.env.STATE_SHA || "");
  // Invalid-token scenario: a separate, random, never-issued token, so no live credential is revoked.
  if (process.env.OBSERVE_MODE === "invalid") token = crypto.randomBytes(30).toString("base64url").slice(0, 40);
  else need("CF_API_TOKEN");
  const { identity } = await readProduction();
  const decision = decide({ version: desired.version }, identity);
  setOutput("action", decision.action);
  setOutput("version", String(desired.version));
  setOutput("commit", desired.sha);
  setOutput("omit", desired.omit.join(","));
  setOutput("raised_ms", String(desired.raisedAtMs ?? ""));
  setOutput("decide_ms", String(startedMs));
  const line = `Decide: desired cv=${desired.version}, production ${id(identity)} → ${decision.action === "not-confirmed" ? "Not confirmed" : decision.action} (${decision.reason})`;
  console.log(line);
  summary(`- ${line}`);
  // Not confirmed is reported, not failed: Build and Deploy are skipped.
} else if (cmd === "deploy") {
  need("CF_ACCOUNT_ID", "CF_PAGES_PROJECT", "CF_API_TOKEN", "GITHUB_REPOSITORY");
  const version = Number(values.version);
  const commit = values.commit;
  if (!Number.isInteger(version) || !isFullSha(commit) || !values.dir || !values.record) throw new Error("--dir --version --commit --record are required");
  const record = { version, commit, holdSeconds: Number(values.hold), imageVersion: process.env.ImageVersion ?? null };
  if (record.holdSeconds > 0) {
    record.holdStartMs = Date.now();
    await new Promise((r) => setTimeout(r, record.holdSeconds * 1000));
    record.holdEndMs = Date.now();
  }
  // Pre-promotion check: re-read production with the deploy token, then promote or refuse.
  record.checkStartMs = Date.now();
  const { identity } = await readProduction();
  const ancestry = identity.readable && !identity.empty && identity.commit !== commit ? isAncestor(identity.commit, commit) : null;
  const check = prePromotion({ version, commit }, identity, ancestry);
  record.checkEndMs = Date.now();
  record.check = { production: id(identity), ancestry, ...check };
  console.log(`Check: ours cv=${version}, production ${id(identity)}, ancestry ${ancestry} → ${check.outcome} (${check.reason})`);
  if (!check.promote) {
    record.outcome = check.outcome;
    writeJson(values.record, record);
    setOutput("promoted", "false");
    summary(`- Pre-promotion check: **${check.outcome}** (${check.reason}); nothing promoted`);
  } else {
    // The pinned wrangler only (config.json versions.wrangler).
    const installed = /(\d+\.\d+\.\d+)/.exec(spawnSync("wrangler", ["--version"], { encoding: "utf8" }).stdout ?? "")?.[1];
    if (installed !== cfg.versions.wrangler) throw new Error(`wrangler ${installed} is not the pinned ${cfg.versions.wrangler}`);
    record.wrangler = installed;
    record.wranglerStartMs = Date.now();
    const w = wrangler([
      "pages", "deploy", values.dir,
      "--project-name", project,
      "--branch", cfg.host.productionBranch,
      "--commit-hash", commit,
      "--commit-message", commitMessage(version),
      "--commit-dirty=true",
    ]);
    record.wranglerEndMs = Date.now();
    record.wranglerExit = w.status;
    if (w.status !== 0) {
      record.outcome = "deploy-failed";
      writeJson(values.record, record);
      setOutput("promoted", "false");
      console.error(w.output.slice(-2000));
      process.exit(1);
    }
    // Host-side stage times of the new deployment, found by its metadata.
    const mine = (await listDeployments()).find((d) => d.deployment_trigger?.metadata?.commit_message === commitMessage(version) && d.deployment_trigger?.metadata?.commit_hash === commit);
    record.hostStages = (mine?.stages ?? []).map((s) => ({ name: s.name, status: s.status, startedOn: s.started_on, endedOn: s.ended_on }));
    record.hostCreatedOn = mine?.created_on ?? null;
    const after = await readProduction();
    record.canonicalAfter = id(after.identity);
    record.promotedImmediately = after.identity.readable && after.identity.version === version;
    record.outcome = "promoted";
    writeJson(values.record, record);
    setOutput("promoted", "true");
    console.log(`Deploy: cv=${version} uploaded and promoted in ${record.wranglerEndMs - record.wranglerStartMs} ms; canonical now ${record.canonicalAfter}; check→promotion window ${record.wranglerEndMs - record.checkEndMs} ms`);
  }
} else if (cmd === "list") {
  need("CF_ACCOUNT_ID", "CF_PAGES_PROJECT", "CF_API_TOKEN");
  const list = await listDeployments();
  const { canonicalId } = await readProduction();
  const rows = list.map((d) => ({
    placeholder: knownIds.get(d.id),
    environment: d.environment,
    canonical: d.id === canonicalId,
    commitMessage: d.deployment_trigger?.metadata?.commit_message ?? null,
    createdOn: d.created_on,
    stage: `${d.latest_stage?.name}/${d.latest_stage?.status}`,
  }));
  for (const r of rows) console.log(JSON.stringify(r));
  if (values.out) {
    // Private, 1-day artifact: the Mac and the runner observer need the real URLs.
    writeJson(values.out, {
      productionUrl: `https://${project}.pages.dev`,
      deployments: list.map((d) => ({ placeholder: knownIds.get(d.id), url: d.url, id: d.id, environment: d.environment, canonical: d.id === canonicalId, createdOn: d.created_on })),
      redactCheck: [project, ...list.map((d) => d.id)],
    });
  }
} else if (cmd === "check-readonly") {
  need("CF_ACCOUNT_ID", "CF_PAGES_PROJECT", "CF_API_TOKEN");
  const read = await api("GET", projectRoute());
  const deployments = await api("GET", `${projectRoute()}/deployments`);
  // A harmless write: deleting a deployment id that cannot exist. Only 403
  // (refused) confirms read-only; any other status or error stops the dry run.
  const write = await api("DELETE", `${projectRoute()}/deployments/00000000-0000-0000-0000-000000000000`);
  const result = {
    readProject: read?.status ?? "network error",
    canonicalReadable: parseIdentity(read).readable,
    readDeployments: deployments?.status ?? "network error",
    writeAttempt: write?.status ?? "network error",
    writeErrors: redact(errors(write)),
  };
  console.log(JSON.stringify(result));
  summary(`- check-readonly: ${JSON.stringify(result)}`);
  if (write?.status !== 403) {
    console.error(`write attempt: ${write?.status ?? "network error"}; not confirmed read-only: stop and tell the Owner.`);
    process.exit(1);
  }
} else if (cmd === "rollback") {
  need("CF_ACCOUNT_ID", "CF_PAGES_PROJECT", "CF_API_TOKEN");
  const before = await readProduction();
  const previous = (await listDeployments())
    .filter((d) => d.environment === "production" && d.id !== before.canonicalId && d.latest_stage?.status === "success")
    .sort((a, b) => Date.parse(b.created_on) - Date.parse(a.created_on))[0];
  if (!previous) throw new Error("no previous production deployment to roll back to");
  const atMs = Date.now();
  const res = await api("POST", `${projectRoute()}/deployments/${previous.id}/rollback`);
  const after = await readProduction();
  const line = `rollback at ${new Date(atMs).toISOString()} to ${knownIds.get(previous.id)}: HTTP ${res?.status} ${redact(errors(res))}; canonical before ${id(before.identity)}, after ${id(after.identity)}; metadata names the rolled-back version: ${after.identity.readable && `cv=${after.identity.version}` === previous.deployment_trigger?.metadata?.commit_message}`;
  console.log(line);
  summary(`- ${line}`);
} else if (cmd === "delete-superseded") {
  need("CF_ACCOUNT_ID", "CF_PAGES_PROJECT", "CF_API_TOKEN");
  const { canonicalId } = await readProduction();
  if (!canonicalId) throw new Error("no canonical deployment: refusing to delete");
  for (const d of await listDeployments()) {
    if (d.id === canonicalId) continue;
    const atMs = Date.now();
    const del = await api("DELETE", `${projectRoute()}/deployments/${d.id}`);
    const get = await api("GET", `${projectRoute()}/deployments/${d.id}`);
    const line = `delete ${knownIds.get(d.id)} at ${new Date(atMs).toISOString()}: DELETE ${del?.status} ${redact(errors(del))}; GET after ${get?.status} (${get?.status === 404 ? "deletion confirmed" : "NOT confirmed"})`;
    console.log(line);
    summary(`- ${line}`);
  }
} else if (cmd === "delete-project") {
  need("CF_ACCOUNT_ID", "CF_PAGES_PROJECT", "CF_API_TOKEN");
  const atMs = Date.now();
  const del = await api("DELETE", projectRoute());
  const get = await api("GET", projectRoute());
  const line = `delete project <project> at ${new Date(atMs).toISOString()}: DELETE ${del?.status} ${redact(errors(del))}; GET after ${get?.status}`;
  console.log(line);
  summary(`- ${line}`);
} else if (cmd === "verify-revoked") {
  need("CF_ACCOUNT_ID", "DEPLOY_TOKEN", "OBSERVE_TOKEN");
  let allRefused = true;
  for (const [name, value] of [["deploy", process.env.DEPLOY_TOKEN], ["observe", process.env.OBSERVE_TOKEN]]) {
    token = value;
    const user = await api("GET", "/user/tokens/verify", value);
    const acct = await api("GET", `/accounts/${account}/tokens/verify`, value);
    const pages = await api("GET", `/accounts/${account}/pages/projects`, value);
    const refused = user?.status === 401 && acct?.status !== 200 && pages?.status !== 200;
    allRefused &&= refused;
    const line = `${name} token: /user/tokens/verify ${user?.status}, /accounts/<account>/tokens/verify ${acct?.status}, pages projects ${pages?.status} → ${refused ? "revoked (401)" : "NOT confirmed revoked"}`;
    console.log(line);
    summary(`- ${line}`);
  }
  if (!allRefused) process.exit(1);
} else {
  throw new Error("commands: decide | deploy | list | check-readonly | rollback | delete-superseded | delete-project | verify-revoked");
}
