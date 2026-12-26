// Stand-ins for GitHub and Cloudflare in the provisioning tests (story 19.1):
// one HTTP server in the test's own process, and two small commands, `gh` and
// `curl`, that pass a script's calls on to it. They hold what the scripts
// create in memory and model only the endpoints those scripts use. They prove
// the scripts' logic, not the providers' answers. Because the server lives in
// the test's process, a script must be started with `runScript`, never with
// spawnSync, which would block it.
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";

const REAL_CURL = spawnSync("bash", ["-c", "command -v curl"], {
  encoding: "utf8",
}).stdout.trim();

// `gh`: sends its arguments, NUL-separated, then its input when it takes one;
// `--jq` is applied here, with the real jq.
const GH = String.raw`#!/bin/bash
set -o pipefail
jq="" input=0 args=()
while [ "$#" -gt 0 ]; do
  case "$1" in
  --jq) jq="$2"; shift ;;
  --input) input=1; shift ;;
  *) args+=("$1") ;;
  esac
  shift
done
[ "${"$"}{args[0]} ${"$"}{args[1]}" != "secret set" ] || input=1
answer="$({ printf '%s\0' "${"$"}{args[@]}"; printf '\0'; [ "$input" = 0 ] || cat; } |
  "$REAL_CURL" --silent --fail --data-binary @- "$FAKE_URL/gh")" || {
  echo "gh: Not Found (HTTP 404)" >&2
  exit 1
}
if [ -n "$jq" ]; then jq -r "$jq" <<<"$answer"; else printf '%s' "$answer"; fi
`;

// `curl`: the real one, with the provider's address replaced.
const CURL = String.raw`#!/bin/bash
args=()
for arg; do
  args+=("${"$"}{arg/#https:\/\/api.cloudflare.com\/client\/v4/$FAKE_URL/cloudflare}")
done
exec "$REAL_CURL" "${"$"}{args[@]}"
`;

/** Puts the stand-ins into a folder for the front of PATH. */
export function installCommands(bin, names) {
  for (const [name, text] of Object.entries({ gh: GH, curl: CURL })) {
    if (!names.includes(name)) continue;
    writeFileSync(path.join(bin, name), text);
    chmodSync(path.join(bin, name), 0o755);
  }
}

/** Runs a script without blocking this process. */
export function runScript(file, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn("bash", [file, ...args], {
      env: { ...env, REAL_CURL },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", reject);
    child.on("close", (status) =>
      resolve({ status, stdout, stderr, output: stdout + stderr }),
    );
  });
}

/**
 * The repository's environments, rulesets, variables and secrets. The worst
 * case where GitHub documents nothing: replacing an environment without naming
 * its reviewers drops them.
 */
function github(state, text) {
  const end = text.indexOf("\0\0");
  const args = text.slice(0, end).split("\0");
  const input = text.slice(end + 2);
  const take = (flag) => {
    const at = args.lastIndexOf(flag);
    return at < 0 ? undefined : args.splice(at, 2)[1];
  };
  if (args[0] !== "api") {
    const [kind, verb, name] = args;
    const values = (state[`${kind}s`][take("--env") ?? "repository"] ??= {});
    if (verb === "set") values[name] = take("--body") ?? input;
    if (verb === "get") return values[name];
    return Object.keys(values).map((name) => ({ name }));
  }
  const method = take("-X") ?? "GET";
  const route = args[1].replace(/\?.*$/, "");
  const fixed = {
    user: { id: 77 },
    "apps/github-actions": { id: 15368 },
    "repos/owner/repo": { id: 1 },
  };
  if (fixed[route]) return fixed[route];
  const [kind, name, policies] = route
    .replace("repos/owner/repo/", "")
    .split("/");
  const body = input ? JSON.parse(input) : undefined;
  if (kind === "environments") {
    const { environments } = state;
    if (name === undefined) {
      return {
        environments: Object.keys(environments).map((name) => ({ name })),
      };
    }
    if (method === "PUT") {
      environments[name] = {
        branches: environments[name]?.branches ?? [],
        can_admins_bypass: true,
        protection_rules: body?.reviewers
          ? [
              {
                type: "required_reviewers",
                reviewers: body.reviewers.map(({ type, id }) => ({
                  type,
                  reviewer: { id },
                })),
              },
            ]
          : [],
      };
    }
    if (method === "POST") environments[name].branches.push("main");
    if (!policies) return environments[name];
    const { branches } = environments[name];
    return { branch_policies: branches.map((name) => ({ name })) };
  }
  if (kind === "rulesets") {
    const { rulesets } = state;
    if (method === "POST") {
      rulesets.push({ ...body, id: rulesets.length + 1 });
      return rulesets.at(-1);
    }
    if (name === undefined) return rulesets;
    if (method === "PUT") rulesets[name - 1] = { ...body, id: Number(name) };
    return rulesets[name - 1];
  }
  return undefined;
}

/** The result of one Cloudflare call, or undefined for a refusal. */
function cloudflare(state, method, url, body) {
  const route = url.pathname;
  const last = route.split("/").at(-1);
  /** Appends the body, with an id, to a list of the state. */
  const add = (list) => {
    list.push({ id: `${list.length + 1}`.padStart(32, "0"), ...body });
    return list.at(-1);
  };
  if (state.refuse && `${method} ${route}`.includes(state.refuse)) return;
  if (route === "/zones") {
    return state.zones.filter((z) => z.name === url.searchParams.get("name"));
  }
  const account = route.replace(/^\/accounts\/[0-9a-f]{32}/, "");
  if (account === "/pages/projects" && method === "POST") {
    state.project = { ...body, subdomain: `${body.name}.pages.dev` };
    return state.project;
  }
  if (account.startsWith("/pages/projects/")) {
    if (!account.endsWith("/domains")) return state.project;
    if (method === "POST") {
      state.domains.push({ ...body, status: state.domainStatus });
    }
    return state.domains;
  }
  if (account === "/access/service_tokens") {
    if (method === "GET") return state.tokens;
    const token = add(state.tokens);
    return { ...token, client_id: "client", client_secret: "secret" };
  }
  if (account === "/access/identity_providers") {
    return [{ id: "otp", type: "onetimepin" }];
  }
  if (account.startsWith("/access/apps")) {
    if (method === "GET") return state.apps;
    if (method === "POST") return add(state.apps);
    const at = state.apps.findIndex((app) => app.id === last);
    state.apps[at] = { id: last, ...body };
    return state.apps[at];
  }
  if (account === "/rum/site_info/list") return state.rum;

  const zone = route.replace(/^\/zones\/[0-9a-f]{32}/, "");
  if (zone.startsWith("/settings/")) {
    if (method === "PATCH" && !state.stuck.includes(last)) {
      state.settings[last] = body.value;
    }
    return { id: last, value: state.settings[last] };
  }
  if (zone === "/bot_management") {
    if (method === "PUT") Object.assign(state.bots, body);
    return state.bots;
  }
  if (zone === "/dns_records") {
    if (method === "POST") return add(state.records);
    return state.records.filter((record) =>
      ["type", "name"].every((k) => record[k] === url.searchParams.get(k)),
    );
  }
  if (zone === "/rulesets") {
    return state.redirects
      ? [{ kind: "zone", phase: "http_request_dynamic_redirect" }]
      : [];
  }
  if (zone.endsWith("/http_request_dynamic_redirect/entrypoint")) {
    if (method === "PUT") state.redirects = body;
    return state.redirects;
  }
  return undefined;
}

/**
 * Starts the server. `world(states)` gives one test its own providers: the
 * address for FAKE_URL, the live states, and a log of the Cloudflare calls.
 */
export async function startProviders() {
  const worlds = [];
  const server = createServer((request, response) => {
    // A fault of the stand-in fails the call at once; it must not hang it.
    answer(request, response).catch((error) => {
      console.error(error);
      response.statusCode = 500;
      response.end();
    });
  });
  async function answer(request, response) {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const text = Buffer.concat(chunks).toString("utf8");
    const url = new URL(request.url, "http://fake");
    const [, id, provider] = url.pathname.split("/");
    const world = worlds[Number(id)];
    let result;
    let body;
    if (provider === "gh") {
      result = github(world.github, text);
      body = typeof result === "string" ? result : JSON.stringify(result);
    } else {
      url.pathname = url.pathname.replace(/^\/[^/]+\/[^/]+/, "");
      const { method } = request;
      world.calls.push(`${method} ${url.pathname}${url.search} ${text}`);
      const data = text ? JSON.parse(text) : undefined;
      result = cloudflare(world.cloudflare, method, url, data);
      const errors = [{ code: 1, message: "refused" }];
      body = JSON.stringify(
        result === undefined
          ? { success: false, errors }
          : { success: true, result },
      );
    }
    response.statusCode = result === undefined ? 404 : 200;
    response.end(body);
  }
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return {
    world({ github = {}, cloudflare = {} } = {}) {
      const id = worlds.length;
      const world = {
        url: `http://127.0.0.1:${server.address().port}/${id}`,
        github: {
          environments: {},
          rulesets: [],
          variables: {},
          secrets: {},
          ...structuredClone(github),
        },
        cloudflare: structuredClone(cloudflare),
        calls: [],
      };
      worlds.push(world);
      return world;
    },
    close: () =>
      new Promise((done) => {
        server.close(done);
        server.closeAllConnections();
      }),
  };
}
