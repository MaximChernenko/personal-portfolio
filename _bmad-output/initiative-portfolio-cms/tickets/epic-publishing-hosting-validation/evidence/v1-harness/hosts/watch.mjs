// V1 takedown timer (disposable). Requests one placeholder URL from the
// gitignored targets file every --interval ms for --seconds, unauthenticated,
// without following redirects, and prints only status transitions:
// time, placeholder host, path, status, release marker. Used to time dashboard
// takedowns from outside. Nothing identifying is printed.
//
//   node hosts/watch.mjs --targets hosts/probe-targets.json --host "<site>" --path /en/ [--seconds 600] [--interval 1000]
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    targets: { type: "string" },
    host: { type: "string", default: "<site>" },
    path: { type: "string", default: "/en/" },
    seconds: { type: "string", default: "600" },
    interval: { type: "string", default: "1000" },
  },
});
const targets = JSON.parse(fs.readFileSync(path.resolve(values.targets), "utf8"));
const base = targets.hosts[values.host];
if (!base) throw new Error(`unknown host placeholder ${values.host}`);
const url = new URL(values.path, base);
const end = Date.now() + Number(values.seconds) * 1000;
let last = null;
while (Date.now() < end) {
  let status;
  let release = null;
  try {
    const res = await fetch(url, { redirect: "manual", headers: { "cache-control": "no-cache", "user-agent": "v1-watch" } });
    status = res.status;
    release = (await res.text()).match(/data-release="([^"]+)"/)?.[1] ?? null;
  } catch (e) {
    status = `error:${e.cause?.code ?? e.name}`;
  }
  const key = `${status} ${release ?? "-"}`;
  if (key !== last) {
    console.log(`${new Date().toISOString()} ${values.host}${values.path} ${key}`);
    last = key;
  }
  await new Promise((r) => setTimeout(r, Number(values.interval)));
}
console.log(`${new Date().toISOString()} watch ended`);
