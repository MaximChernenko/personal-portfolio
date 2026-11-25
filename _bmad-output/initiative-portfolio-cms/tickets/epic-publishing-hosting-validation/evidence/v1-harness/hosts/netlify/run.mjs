// V1 Phase 1 Netlify driver (disposable). Wraps the pinned Netlify CLI for
// deploys and the documented REST API (api.netlify.com) for reads and deploy
// deletion. It never prints the token, and never prints real site names,
// hostnames, account slugs or deployment ids: those stay in the gitignored
// hosts/.state/netlify.json; output uses placeholders (<site>, <deploy-R1>).
//
//   node hosts/netlify/run.mjs check                     token works (prints nothing identifying)
//   node hosts/netlify/run.mjs deploy <key> [--prod]      deploy deploy/netlify-<key> (key R1, R2-A, R3-B, …)
//   node hosts/netlify/run.mjs published                 active deploy from the site API (identity, step 4)
//   node hosts/netlify/run.mjs rollback <key>            restore that deploy to production (step 5)
//   node hosts/netlify/run.mjs deploys                   list deploys: placeholder, state, published
//   node hosts/netlify/run.mjs site                      selected non-identifying site settings
//   node hosts/netlify/run.mjs delete-deploy <R>         DELETE that release's deploy
//
// The token is read from NETLIFY_AUTH_TOKEN in the harness's gitignored
// .env.local (created by the Owner; never pasted into a conversation) and
// passed to the CLI through the environment, not the command line.
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const harness = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const stateFile = path.join(harness, "hosts", ".state", "netlify.json");
const targetsFile = path.join(harness, "hosts", "probe-targets.json");
const API = "https://api.netlify.com/api/v1";

function token() {
  const file = path.join(harness, ".env.local");
  if (!fs.existsSync(file)) throw new Error(".env.local is missing (NETLIFY_AUTH_TOKEN)");
  const line = fs
    .readFileSync(file, "utf8")
    .split("\n")
    .find((l) => l.startsWith("NETLIFY_AUTH_TOKEN="));
  const value = line?.slice("NETLIFY_AUTH_TOKEN=".length).trim().replace(/^["']|["']$/g, "");
  if (!value) throw new Error("NETLIFY_AUTH_TOKEN is empty in .env.local");
  return value;
}

const load = () => (fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : { deploys: {} });
function save(state) {
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
  writeTargets(state);
}

const permalink = (state, id) => `https://${id}--${state.siteName}.netlify.app`;

// Secrets that must never appear in printed or recorded output.
function secrets(state, tok) {
  return [tok, state.siteName, state.siteId, state.accountSlug, ...Object.values(state.deploys).map((d) => d.id)].filter(
    Boolean,
  );
}
function redact(text, state, tok) {
  let out = String(text);
  for (const [r, d] of Object.entries(state.deploys)) out = out.split(`${d.id}--${state.siteName}`).join(`<deploy-${r}>`);
  if (state.siteName) out = out.split(`${state.siteName}.netlify.app`).join("<site>");
  for (const s of secrets(state, tok)) out = out.split(s).join("<redacted>");
  return out.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "<email>");
}

// Deploy hosts first: the production hostname is a suffix of every permalink.
function writeTargets(state) {
  if (!state.siteName) return;
  const hosts = {};
  for (const [r, d] of Object.entries(state.deploys)) if (d.deleteStatus !== 204) hosts[`<deploy-${r}>`] = permalink(state, d.id);
  hosts["<site>"] = `https://${state.siteName}.netlify.app`;
  const paths = ["/version.json", "/en/", "/en/work/b/", "/media/project-b-640.png", "/en/x", "/uk/x", "/x", "/en/work/zz/"];
  const requests = Object.keys(hosts).flatMap((host) => paths.map((p) => ({ host, path: p })));
  const redactCheck = [state.siteName, state.siteId, ...Object.values(state.deploys).map((d) => d.id)];
  fs.writeFileSync(targetsFile, JSON.stringify({ hosts, requests, redactCheck }, null, 2) + "\n", { mode: 0o600 });
}

async function api(method, route, tok) {
  const res = await fetch(`${API}${route}`, { method, headers: { authorization: `Bearer ${tok}` } });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

function cli(args, tok, state) {
  const bin = path.join(harness, "node_modules", ".bin", "netlify");
  const res = spawnSync(bin, args, {
    cwd: path.join(harness, "hosts", "netlify"),
    env: { ...process.env, NETLIFY_AUTH_TOKEN: tok, CI: "1" },
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  if (res.status !== 0) {
    throw new Error(`netlify ${args[0]} failed (${res.status}):\n${redact(`${res.stderr}\n${res.stdout}`, state, tok).slice(-2000)}`);
  }
  return res.stdout;
}

const [cmd, arg, flag] = process.argv.slice(2);
const tok = token();
const state = load();

if (cmd === "check") {
  const { status, body } = await api("GET", "/accounts", tok);
  if (status !== 200) throw new Error(`token check failed: HTTP ${status}`);
  if (body.length !== 1) throw new Error(`expected exactly one team, found ${body.length}; ask the Owner which to use`);
  state.accountSlug = body[0].slug;
  save(state);
  console.log(`token OK; one team; plan type: ${body[0].type_name ?? body[0].type ?? "unknown"}`);
} else if (cmd === "deploy") {
  if (!/^R[123](-[A-Z0-9]+)?$/.test(arg ?? "")) throw new Error("deploy needs a key such as R1 or R2-A");
  const dir = path.join(harness, "deploy", `netlify-${arg}`);
  if (!fs.existsSync(path.join(dir, "version.json"))) throw new Error(`missing ${path.relative(harness, dir)}`);
  if (!state.accountSlug) throw new Error("run check first");
  const release = JSON.parse(fs.readFileSync(path.join(dir, "version.json"), "utf8"));
  // Deploy metadata carries the content version and source commit (step 4).
  const message = `v1 fixture ${arg} content=${release.release}/${release.contentVersion} build=${release.buildId} commit=fd7a74e`;
  const args = ["deploy", "--dir", dir, "--no-build", "--json", "--message", message];
  if (flag === "--prod") args.push("--prod");
  if (state.siteId) args.push("--site", state.siteId);
  else {
    state.siteName = `v1fx-${crypto.randomBytes(5).toString("hex")}`;
    args.push("--site-name", state.siteName, "--team", state.accountSlug);
  }
  const startedAt = new Date().toISOString();
  const out = JSON.parse(cli(args, tok, state));
  state.siteId = out.site_id;
  state.siteName = out.site_name ?? state.siteName;
  state.deploys[arg] = { id: out.deploy_id, prod: flag === "--prod", startedAt, finishedAt: new Date().toISOString() };
  save(state);
  console.log(`${arg} (${message.replace(/^v1 fixture \S+ /, "")}) deployed as <deploy-${arg}>${flag === "--prod" ? " to production (<site>)" : " (draft)"}; ${startedAt} → ${state.deploys[arg].finishedAt}`);
} else if (cmd === "deploys") {
  const { status, body } = await api("GET", `/sites/${state.siteId}/deploys`, tok);
  if (status !== 200) throw new Error(`HTTP ${status}`);
  const { body: site } = await api("GET", `/sites/${state.siteId}`, tok);
  const byId = Object.fromEntries(Object.entries(state.deploys).map(([r, d]) => [d.id, `<deploy-${r}>`]));
  for (const d of body) {
    const published = site.published_deploy?.id === d.id;
    console.log(`${byId[d.id] ?? "<deploy-unknown>"} state=${d.state} context=${d.context} published=${published} created=${d.created_at}`);
  }
} else if (cmd === "published") {
  const { status, body: site } = await api("GET", `/sites/${state.siteId}`, tok);
  if (status !== 200) throw new Error(`HTTP ${status}`);
  const byId = Object.fromEntries(Object.entries(state.deploys).map(([r, d]) => [d.id, `<deploy-${r}>`]));
  const p = site.published_deploy ?? {};
  const { body: d } = await api("GET", `/deploys/${p.id}`, tok);
  const out = {
    published: byId[p.id] ?? "<deploy-unknown>",
    published_at: p.published_at ?? d?.published_at ?? null,
    title: d?.title ?? null,
    commit_ref: d?.commit_ref ?? null,
    branch: d?.branch ?? null,
    context: d?.context ?? null,
    state: d?.state ?? null,
    locked: site.published_deploy?.locked ?? d?.locked ?? null,
  };
  console.log(redact(JSON.stringify(out), state, tok));
} else if (cmd === "rollback") {
  const d = state.deploys[arg];
  if (!d) throw new Error(`no deploy recorded for ${arg}`);
  const at = new Date().toISOString();
  const { status } = await api("POST", `/sites/${state.siteId}/deploys/${d.id}/restore`, tok);
  console.log(`restore <deploy-${arg}> at ${at}: HTTP ${status}`);
} else if (cmd === "site") {
  const { status, body } = await api("GET", `/sites/${state.siteId}`, tok);
  if (status !== 200) throw new Error(`HTTP ${status}`);
  const keys = Object.keys(body).filter((k) => /pass|auth|protect|visib|access|private|disabled|lock|retention|prerender|ssl|state|plan/i.test(k));
  const picked = Object.fromEntries(keys.map((k) => [k, body[k]]));
  console.log(redact(JSON.stringify(picked, null, 2), state, tok));
} else if (cmd === "delete-deploy") {
  const d = state.deploys[arg];
  if (!d) throw new Error(`no deploy recorded for ${arg}`);
  const at = new Date().toISOString();
  const { status, body } = await api("DELETE", `/deploys/${d.id}`, tok);
  d.deleteRequestedAt = at;
  d.deleteStatus = status;
  save(state);
  console.log(`DELETE <deploy-${arg}> at ${at}: HTTP ${status}${body?.message ? ` (${redact(body.message, state, tok)})` : ""}`);
} else {
  throw new Error("commands: check | deploy <R> [--prod] | published | rollback <key> | deploys | site | delete-deploy <R>");
}
