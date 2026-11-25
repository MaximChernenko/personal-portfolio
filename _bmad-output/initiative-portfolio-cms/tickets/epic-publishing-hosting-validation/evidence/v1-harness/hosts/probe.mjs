// V1 probe: unauthenticated GETs against the hosts named in a targets file,
// recorded as redacted JSON (AD-22). Written in Phase 0; it is never pointed
// at a provider before the Owner approves that provider's phase.
//
//   node hosts/probe.mjs --targets hosts/probe-targets.json --label <label>
//        [--headers <deploy dir>/_headers] [--repeat <n> --interval <ms>]
//
// targets file (gitignored, holds real hostnames):
//   { "hosts": { "<deploy-R1>": "https://...", "<site>": "https://..." },
//     "requests": [ { "host": "<deploy-R1>", "path": "/en/work/b/" } ],
//     "redactCheck": ["<raw ids or names that must never be written>"] }
// List the longer hostnames first: redaction runs in this order, and a
// production hostname can be a suffix of a per-deployment hostname.
//
// Recorded per request: time, placeholder host, method, path, status, selected
// non-identifying headers, the CSP's length and SHA-256 (and whether it is
// byte-identical to the rule expected from --headers), version.json fields,
// the HTML release markers and the status of one referenced chunk (path not
// recorded). No cookies or credentials are ever sent; redirects are not
// followed. Real hostnames are replaced by their placeholders, and the output
// is refused if any real hostname survives. Output: hosts/results/<label>.json.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { headersFor, parseHeaders } from "../csp/headers-file.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const { values } = parseArgs({
  options: {
    targets: { type: "string" },
    label: { type: "string" },
    headers: { type: "string" },
    repeat: { type: "string", default: "1" },
    interval: { type: "string", default: "0" },
  },
});
if (!values.targets || !values.label || !/^[\w.-]+$/.test(values.label)) {
  throw new Error("--targets and --label ([A-Za-z0-9_.-]) are required");
}
const targets = JSON.parse(fs.readFileSync(path.resolve(values.targets), "utf8"));
const hosts = new Map(Object.entries(targets.hosts));
const expectedRules = values.headers ? parseHeaders(fs.readFileSync(path.resolve(values.headers), "utf8")) : null;

const SELECTED = [
  "content-type",
  "cache-control",
  "age",
  "cache-status",
  "cf-cache-status",
  "x-robots-tag",
  "strict-transport-security",
  "x-content-type-options",
  "referrer-policy",
  "x-frame-options",
  "permissions-policy",
];

const realHostnames = [...hosts.values()].map((u) => new URL(u).host);
function redact(text) {
  let out = String(text);
  for (const [placeholder, url] of hosts) {
    out = out.split(new URL(url).origin).join(placeholder).split(new URL(url).host).join(placeholder);
  }
  return out;
}
const sha = (s) => crypto.createHash("sha256").update(s, "utf8").digest("base64");

function redactLocation(location, base) {
  if (!location) return null;
  const target = new URL(location, base);
  const known = [...hosts].find(([, url]) => new URL(url).origin === target.origin);
  // Unknown origins (e.g. an access login page) may carry account identifiers
  // in their path: keep only the fact of an external redirect.
  return known ? `${known[0]}${target.pathname}` : "<external-host>/…";
}

async function get(url) {
  return fetch(url, {
    redirect: "manual",
    headers: { "cache-control": "no-cache", pragma: "no-cache", "user-agent": "v1-probe" },
  });
}

async function probe(request, iteration) {
  const base = hosts.get(request.host);
  if (!base) throw new Error(`Unknown host placeholder ${request.host}`);
  const at = new Date().toISOString();
  const res = await get(new URL(request.path, base));
  const row = { at, iteration, host: request.host, method: "GET", path: request.path, status: res.status };
  row.headers = Object.fromEntries(SELECTED.filter((h) => res.headers.has(h)).map((h) => [h, redact(res.headers.get(h))]));
  if (res.headers.has("www-authenticate")) row.headers["www-authenticate"] = res.headers.get("www-authenticate").split(" ")[0];
  row.location = redactLocation(res.headers.get("location"), base);
  const csp = res.headers.get("content-security-policy");
  if (csp) {
    row.csp = {
      chars: csp.length,
      sha256: sha(csp),
      policies: (csp.match(/default-src/g) ?? []).length,
      scriptSrc: /script-src/.test(csp),
      hashes: (csp.match(/'sha256-/g) ?? []).length,
      frameAncestors: /frame-ancestors/.test(csp),
    };
    if (expectedRules) {
      const expected = headersFor(expectedRules, request.path).get("content-security-policy") ?? null;
      row.csp.identicalToExpected = expected === csp;
    }
  }
  const type = res.headers.get("content-type") ?? "";
  if (res.status < 300 || res.status === 404) {
    const body = await res.text();
    if (request.path.endsWith("version.json") && res.status === 200) {
      const v = JSON.parse(body);
      row.version = { release: v.release, contentVersion: v.contentVersion, buildId: v.buildId };
    } else if (type.includes("text/html")) {
      row.html = {
        release: body.match(/data-release="([^"]+)"/)?.[1] ?? null,
        buildId: body.match(/data-build-id="([^"]+)"/)?.[1] ?? null,
        notFound: body.match(/data-not-found="([^"]+)"/)?.[1] ?? null,
        metaCsp: /http-equiv="Content-Security-Policy"/.test(body),
      };
      const chunk = body.match(/<script src="(\/_next\/static\/chunks\/[^"]+\.js)"/)?.[1];
      if (chunk) row.html.chunkStatus = (await get(new URL(chunk, base))).status;
    }
  }
  return row;
}

const rows = [];
const repeat = Number(values.repeat);
for (let i = 0; i < repeat; i += 1) {
  for (const request of targets.requests) rows.push(await probe(request, i));
  if (i < repeat - 1) await new Promise((r) => setTimeout(r, Number(values.interval)));
}

// Partial-deploy check: within one iteration, HTML and version.json on the same
// host must name the same release and build id.
const mixes = [];
for (let i = 0; i < repeat; i += 1) {
  const iter = rows.filter((r) => r.iteration === i);
  for (const v of iter.filter((r) => r.version)) {
    for (const h of iter.filter((r) => r.host === v.host && r.html?.buildId)) {
      if (h.html.buildId !== v.version.buildId) {
        mixes.push({ iteration: i, host: v.host, path: h.path, html: h.html.buildId, version: v.version.buildId });
      }
    }
  }
}

const output = JSON.stringify(
  { label: values.label, evidenceClass: "pending review", requests: rows.length, mixes, rows },
  null,
  2,
);
const leaked = [...realHostnames, ...(targets.redactCheck ?? [])].filter((h) => h && output.includes(h));
if (leaked.length) throw new Error("Refusing to write: a real hostname survived redaction");
const file = path.join(here, "results", `${values.label}.json`);
fs.writeFileSync(file, output + "\n");
console.log(
  rows.map((r) => `${r.at} ${r.host}${r.path} ${r.status}${r.html?.release ? ` ${r.html.release}` : ""}${r.version ? ` ${r.version.release}` : ""}`).join("\n"),
);
console.log(`mixes: ${mixes.length}; written ${path.relative(process.cwd(), file)}`);
