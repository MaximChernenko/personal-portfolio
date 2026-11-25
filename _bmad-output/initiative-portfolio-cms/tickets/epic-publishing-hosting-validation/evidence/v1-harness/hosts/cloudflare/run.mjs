// V1 Cloudflare Pages driver (disposable). Wraps the pinned wrangler CLI for
// Direct Upload deploys and the documented REST API (api.cloudflare.com/client/v4)
// for reads and deployment deletion. It never prints the token, the account id,
// the project name, hostnames or deployment ids: those stay in the gitignored
// hosts/.state/cloudflare.json and hosts/probe-targets-cloudflare.json; output uses
// placeholders (<site>, <deploy-R1>, <alias-main>).
//
//   node hosts/cloudflare/run.mjs check                       token and account work (nothing identifying printed)
//   node hosts/cloudflare/run.mjs create-project              Direct Upload project, random name, production branch "main"
//   node hosts/cloudflare/run.mjs adopt-project               record the one Owner-created Direct Upload project instead
//   node hosts/cloudflare/run.mjs deploy <key> [--prod]       deploy deploy/cloudflare-pages-<key> (key R1, R2-A, …);
//                                                             --prod → branch "main", otherwise branch "preview-<key>"
//   node hosts/cloudflare/run.mjs deployments                 list: placeholder, environment, aliases, canonical, metadata
//   node hosts/cloudflare/run.mjs project                     selected non-identifying project settings
//   node hosts/cloudflare/run.mjs rollback <key>                  documented rollback to that production deployment (step 5)
//   node hosts/cloudflare/run.mjs delete-deployment <key> [--force]
//   node hosts/cloudflare/run.mjs delete-project              Owner-authorized cleanup: delete the whole Pages project
//
// Credentials come from CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in the
// harness's gitignored .env.local (created by the Owner; never pasted into a
// conversation) and reach wrangler through the environment only, so nothing is
// written to wrangler's global config. Wrangler metrics are off; its logs go to
// the gitignored hosts/.state/. Git metadata is passed explicitly so wrangler
// never reads this repository's branch or commit message.
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const harness = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const stateDir = path.join(harness, "hosts", ".state");
const stateFile = path.join(stateDir, "cloudflare.json");
const targetsFile = path.join(harness, "hosts", "probe-targets-cloudflare.json");
const API = "https://api.cloudflare.com/client/v4";
const PRODUCTION_BRANCH = "main";
const COMMIT = "fd7a74e5c51ef715ed53594e0aad6d6875713df5"; // plan baseline_revision

function env() {
  const file = path.join(harness, ".env.local");
  if (!fs.existsSync(file)) throw new Error(".env.local is missing (CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID)");
  const read = (name) =>
    fs
      .readFileSync(file, "utf8")
      .split("\n")
      .find((l) => l.startsWith(`${name}=`))
      ?.slice(name.length + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
  const token = read("CLOUDFLARE_API_TOKEN");
  const account = read("CLOUDFLARE_ACCOUNT_ID");
  if (!token || !account) throw new Error("CLOUDFLARE_API_TOKEN or CLOUDFLARE_ACCOUNT_ID is empty in .env.local");
  return { token, account };
}

const load = () => (fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : { deployments: {} });
function save(state) {
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
  writeTargets(state);
}

const host = (url) => new URL(url).host;
// Branch aliases get <alias-<branch>>; per-deployment URLs get <deploy-<key>>.
function placeholders(state) {
  const map = [];
  for (const [key, d] of Object.entries(state.deployments)) {
    if (d.url) map.push([host(d.url), `<deploy-${key}>`]);
    for (const a of d.aliases ?? []) map.push([host(a), `<alias-${host(a).split(".")[0]}>`]);
  }
  if (state.project) map.push([`${state.project}.pages.dev`, "<site>"]);
  return map.sort((a, b) => b[0].length - a[0].length);
}

function secrets(state, creds) {
  return [
    creds.token,
    creds.account,
    state.project,
    ...Object.values(state.deployments).flatMap((d) => [d.id, d.shortId]),
  ].filter(Boolean);
}
function redact(text, state, creds) {
  let out = String(text);
  for (const [h, p] of placeholders(state)) out = out.split(h).join(p);
  for (const s of secrets(state, creds)) out = out.split(s).join("<redacted>");
  return out.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "<email>");
}

function writeTargets(state) {
  if (!state.project) return;
  const hosts = {};
  for (const [h, p] of placeholders(state)) {
    // Deleted deployments stay in the targets: their URLs must be re-probed.
    hosts[p] = `https://${h}`;
  }
  const paths = ["/version.json", "/en/", "/en/work/b/", "/media/project-b-640.png", "/en/x", "/uk/x", "/x", "/en/work/zz/"];
  const requests = Object.keys(hosts).flatMap((h) => paths.map((p) => ({ host: h, path: p })));
  const redactCheck = [state.project, ...Object.values(state.deployments).flatMap((d) => [d.id, d.shortId])].filter(Boolean);
  fs.writeFileSync(targetsFile, JSON.stringify({ hosts, requests, redactCheck }, null, 2) + "\n", { mode: 0o600 });
}

async function api(method, route, creds) {
  const res = await fetch(`${API}${route}`, { method, headers: { authorization: `Bearer ${creds.token}` } });
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text.slice(0, 200) };
  }
  return { status: res.status, body };
}
const errors = (body) => (body?.errors ?? []).map((e) => `${e.code}: ${e.message}`).join("; ");

function wrangler(args, state, creds) {
  const bin = path.join(harness, "node_modules", ".bin", "wrangler");
  const outputFile = path.join(stateDir, `wrangler-output-${Date.now()}.ndjson`);
  fs.mkdirSync(stateDir, { recursive: true });
  const res = spawnSync(bin, args, {
    cwd: path.join(harness, "hosts", "cloudflare"),
    env: {
      ...process.env,
      CLOUDFLARE_API_TOKEN: creds.token,
      CLOUDFLARE_ACCOUNT_ID: creds.account,
      WRANGLER_SEND_METRICS: "false",
      WRANGLER_LOG_PATH: path.join(stateDir, "wrangler-logs"),
      WRANGLER_OUTPUT_FILE_PATH: outputFile,
      CI: "1",
    },
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  // Since 2026, wrangler may delegate Pages commands to Workers ("the latest
  // version of Cloudflare Pages, now part of Cloudflare Workers"). V1 tests
  // classic Pages only (Q4): any delegation aborts, even on exit status 0.
  const combined = `${res.stderr}\n${res.stdout}`;
  if (/Delegating to the latest version|now part of Cloudflare Workers/i.test(combined)) {
    throw new Error(`wrangler ${args.slice(0, 2).join(" ")} delegated to Workers; aborted (Q4). Exit ${res.status}.`);
  }
  if (res.status !== 0) {
    throw new Error(`wrangler ${args.slice(0, 2).join(" ")} failed (${res.status}):\n${redact(combined, state, creds).slice(-2000)}`);
  }
  const entries = fs.existsSync(outputFile)
    ? fs
        .readFileSync(outputFile, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((l) => JSON.parse(l))
    : [];
  return { stdout: res.stdout, entries };
}

async function listDeployments(state, creds) {
  const { status, body } = await api("GET", `/accounts/${creds.account}/pages/projects/${state.project}/deployments`, creds);
  if (status !== 200) throw new Error(`deployments: HTTP ${status} ${errors(body)}`);
  return body.result;
}

const [cmd, arg, flag] = process.argv.slice(2);
const creds = env();
const state = load();

if (cmd === "check") {
  let v = await api("GET", "/user/tokens/verify", creds);
  if (v.status !== 200) v = await api("GET", `/accounts/${creds.account}/tokens/verify`, creds);
  if (v.status !== 200 || v.body?.result?.status !== "active") throw new Error(`token verify failed: HTTP ${v.status} ${errors(v.body)}`);
  const expires = v.body.result.expires_on ?? null;
  const p = await api("GET", `/accounts/${creds.account}/pages/projects`, creds);
  if (p.status !== 200) throw new Error(`pages projects: HTTP ${p.status} ${errors(p.body)}`);
  console.log(`token active; expires_on ${expires ?? "not set"}; Pages projects visible in the account: ${p.body.result.length}`);
} else if (cmd === "create-project") {
  if (state.project) throw new Error("project already recorded in hosts/.state/cloudflare.json");
  state.project = `v1fx-${crypto.randomBytes(5).toString("hex")}`;
  wrangler(["pages", "project", "create", state.project, "--production-branch", PRODUCTION_BRANCH], state, creds);
  state.createdAt = new Date().toISOString();
  save(state);
  console.log(`project <site> created (Direct Upload, production branch ${PRODUCTION_BRANCH}) at ${state.createdAt}`);
} else if (cmd === "adopt-project") {
  // For a Pages project the Owner created in the dashboard (Direct Upload).
  // Requires exactly one Pages project in the account; prints no identifier.
  if (state.project) throw new Error("project already recorded in hosts/.state/cloudflare.json");
  const { status, body } = await api("GET", `/accounts/${creds.account}/pages/projects`, creds);
  if (status !== 200) throw new Error(`pages projects: HTTP ${status} ${errors(body)}`);
  if (body.result.length !== 1) throw new Error(`expected exactly one Pages project, found ${body.result.length}`);
  const p = body.result[0];
  if (p.source) throw new Error(`project has a source (${p.source.type}); V1 needs Direct Upload with no Git connection`);
  state.project = p.name;
  state.adoptedAt = new Date().toISOString();
  state.productionBranch = p.production_branch;
  save(state);
  console.log(`adopted <site> (Direct Upload, production branch ${p.production_branch}, deployments so far: ${p.latest_deployment ? "some" : "none"})`);
} else if (cmd === "deploy") {
  if (!/^R[123](-[A-Z0-9]+)?$/.test(arg ?? "")) throw new Error("deploy needs a key such as R1 or R2-A");
  if (!state.project) throw new Error("run create-project first");
  const dir = path.join(harness, "deploy", `cloudflare-pages-${arg}`);
  if (!fs.existsSync(path.join(dir, "version.json"))) throw new Error(`missing ${path.relative(harness, dir)}`);
  const release = JSON.parse(fs.readFileSync(path.join(dir, "version.json"), "utf8"));
  const prod = flag === "--prod";
  const branch = prod ? (state.productionBranch ?? PRODUCTION_BRANCH) : `preview-${arg.toLowerCase()}`;
  // Deployment metadata carries the content version and source commit (step 4).
  const message = `v1 fixture ${arg} content=${release.release}/${release.contentVersion} build=${release.buildId}`;
  const startedAt = new Date().toISOString();
  const { entries } = wrangler(
    ["pages", "deploy", dir, "--project-name", state.project, "--branch", branch, "--commit-hash", COMMIT, "--commit-message", message, "--commit-dirty=true"],
    state,
    creds,
  );
  const finishedAt = new Date().toISOString();
  const detailed = entries.find((e) => e.type === "pages-deploy-detailed");
  let id = detailed?.deployment_id;
  if (!id) id = (await listDeployments(state, creds)).find((d) => d.deployment_trigger?.metadata?.commit_message === message)?.id;
  if (!id) throw new Error("deployment id not found in wrangler output or the API list");
  const { body } = await api("GET", `/accounts/${creds.account}/pages/projects/${state.project}/deployments/${id}`, creds);
  const d = body.result;
  // A preview of a release must not overwrite its production entry.
  const key = prod ? arg : `${arg}-preview`;
  state.deployments[key] = { id, shortId: d.short_id, url: d.url, aliases: d.aliases ?? [], environment: d.environment, branch, startedAt, finishedAt };
  save(state);
  const aliases = (d.aliases ?? []).map((a) => `<alias-${host(a).split(".")[0]}>`);
  console.log(
    `${arg} (${message.replace(/^v1 fixture \S+ /, "")}) deployed as <deploy-${key}>, environment ${d.environment}, branch ${branch}, aliases [${aliases.join(", ")}]; ${startedAt} → ${finishedAt}`,
  );
} else if (cmd === "sync") {
  // Rebuild deployment entries from the API: key = release key from the
  // commit message, plus "-preview" for preview deployments. Keeps recorded
  // timestamps and deletion results for ids already known.
  const byId = Object.fromEntries(Object.values(state.deployments).map((d) => [d.id, d]));
  const next = {};
  for (const d of await listDeployments(state, creds)) {
    const release = d.deployment_trigger?.metadata?.commit_message?.match(/^v1 fixture (\S+) /)?.[1];
    if (!release) throw new Error("a deployment without harness metadata exists; ask the Owner");
    const key = d.environment === "production" ? release : `${release}-preview`;
    if (next[key]) throw new Error(`two deployments map to ${key}`);
    next[key] = { ...byId[d.id], id: d.id, shortId: d.short_id, url: d.url, aliases: d.aliases ?? [], environment: d.environment, branch: d.deployment_trigger?.metadata?.branch, createdOn: d.created_on };
  }
  for (const [k, d] of Object.entries(state.deployments)) if (d.deleteStatus && !Object.values(next).some((n) => n.id === d.id)) next[k] = d;
  state.deployments = next;
  save(state);
  console.log(`synced: ${Object.entries(next).map(([k, d]) => `<deploy-${k}> ${d.environment}`).join(", ")}`);
} else if (cmd === "deployments") {
  const list = await listDeployments(state, creds);
  const { body: p } = await api("GET", `/accounts/${creds.account}/pages/projects/${state.project}`, creds);
  const byId = Object.fromEntries(Object.entries(state.deployments).map(([k, d]) => [d.id, `<deploy-${k}>`]));
  for (const d of list) {
    const m = d.deployment_trigger?.metadata ?? {};
    const out = {
      deployment: byId[d.id] ?? "<deploy-unknown>",
      environment: d.environment,
      canonical: p.result?.canonical_deployment?.id === d.id,
      aliases: (d.aliases ?? []).map((a) => a),
      branch: m.branch ?? null,
      commit_hash: m.commit_hash ? `${m.commit_hash.slice(0, 7)}…` : null,
      commit_message: m.commit_message ?? null,
      stage: `${d.latest_stage?.name}/${d.latest_stage?.status}`,
      created_on: d.created_on,
    };
    console.log(redact(JSON.stringify(out), state, creds));
  }
} else if (cmd === "project") {
  const { status, body } = await api("GET", `/accounts/${creds.account}/pages/projects/${state.project}`, creds);
  if (status !== 200) throw new Error(`HTTP ${status} ${errors(body)}`);
  const r = body.result;
  const byId = Object.fromEntries(Object.entries(state.deployments).map(([k, d]) => [d.id, `<deploy-${k}>`]));
  const picked = {
    production_branch: r.production_branch,
    canonical_deployment: byId[r.canonical_deployment?.id] ?? (r.canonical_deployment ? "<deploy-unknown>" : null),
    latest_deployment: byId[r.latest_deployment?.id] ?? (r.latest_deployment ? "<deploy-unknown>" : null),
    source: r.source?.type ?? null,
    other_keys: Object.keys(r).filter((k) => /access|protect|preview|disable|pause|retention/i.test(k)),
  };
  console.log(redact(JSON.stringify(picked, null, 2), state, creds));
} else if (cmd === "rollback") {
  // Documented Pages rollback: POST …/deployments/{id}/rollback (production only).
  const d = state.deployments[arg];
  if (!d) throw new Error(`no deployment recorded for ${arg}`);
  const at = new Date().toISOString();
  const { status, body } = await api("POST", `/accounts/${creds.account}/pages/projects/${state.project}/deployments/${d.id}/rollback`, creds);
  console.log(`rollback to <deploy-${arg}> at ${at}: HTTP ${status}${errors(body) ? ` (${redact(errors(body), state, creds)})` : ""}`);
} else if (cmd === "delete-project") {
  // Owner-authorized cleanup only: DELETE /accounts/{a}/pages/projects/{p}.
  if (!state.project) throw new Error("no project recorded");
  const at = new Date().toISOString();
  const { status, body } = await api("DELETE", `/accounts/${creds.account}/pages/projects/${state.project}`, creds);
  state.projectDeleteRequestedAt = at;
  state.projectDeleteStatus = status;
  save(state);
  console.log(`DELETE project <site> at ${at}: HTTP ${status}${errors(body) ? ` (${redact(errors(body), state, creds)})` : ""}`);
} else if (cmd === "delete-deployment") {
  const d = state.deployments[arg];
  if (!d) throw new Error(`no deployment recorded for ${arg}`);
  const at = new Date().toISOString();
  const q = flag === "--force" ? "?force=true" : "";
  const { status, body } = await api("DELETE", `/accounts/${creds.account}/pages/projects/${state.project}/deployments/${d.id}${q}`, creds);
  d.deleteRequestedAt = at;
  d.deleteStatus = status;
  d.deleteForce = Boolean(q);
  save(state);
  console.log(`DELETE <deploy-${arg}>${q} at ${at}: HTTP ${status}${errors(body) ? ` (${redact(errors(body), state, creds)})` : ""}`);
} else {
  throw new Error("commands: check | create-project | adopt-project | sync | deploy <key> [--prod] | deployments | project | rollback <key> | delete-deployment <key> [--force] | delete-project");
}
