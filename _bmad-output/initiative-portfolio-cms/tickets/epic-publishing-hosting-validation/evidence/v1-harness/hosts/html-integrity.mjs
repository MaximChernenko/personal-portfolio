// V1 host HTML-integrity check (disposable). Requests fixture paths
// unauthenticated from a placeholder host in the gitignored targets file and
// compares each served body byte for byte with the file deployed from
// --dir (the expected file: <path>index.html, the file itself, or the nearest
// locale 404.html for a 404). Added after Netlify injected a <head> comment
// that broke hydration (Owner Decision 4).
//
//   node hosts/html-integrity.mjs --targets hosts/probe-targets.json --host "<site>"
//        --dir deploy/<host>-<release> --label <label>
//
// Recorded per path: status, expected file, identical, byte lengths, the first
// differing offset and, when they differ, a short sanitized excerpt of what was
// inserted and removed (long id-like tokens → <id>, hostnames → placeholders).
// No cookies or credentials are sent; redirects are not followed. Output is
// refused if a real hostname or a redactCheck value survives.
// Output: hosts/results/<label>.json.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const here = path.dirname(fileURLToPath(import.meta.url));
const { values } = parseArgs({
  options: {
    targets: { type: "string" },
    host: { type: "string", default: "<site>" },
    dir: { type: "string" },
    label: { type: "string" },
  },
});
if (!values.targets || !values.dir || !values.label || !/^[\w.-]+$/.test(values.label)) {
  throw new Error("--targets, --dir and --label ([A-Za-z0-9_.-]) are required");
}
const targets = JSON.parse(fs.readFileSync(path.resolve(values.targets), "utf8"));
const base = targets.hosts[values.host];
if (!base) throw new Error(`unknown host placeholder ${values.host}`);
const dir = path.resolve(values.dir);
const version = JSON.parse(fs.readFileSync(path.join(dir, "version.json"), "utf8"));

const PATHS = [
  "/",
  "/en/",
  "/uk/",
  "/en/work/a/",
  "/en/work/b/",
  "/en/x",
  "/uk/x",
  "/x",
  "/version.json",
  "/en/index.txt",
  "/sitemap.xml",
  "/robots.txt",
  "/og/project-a.png",
  "/media/project-b-640.png",
];

function expectedFile(urlPath, status) {
  if (status === 404) {
    const locale = urlPath.match(/^\/(en|uk)\//)?.[1];
    return locale ? `${locale}/404.html` : "404.html";
  }
  return urlPath.endsWith("/") ? `${urlPath.slice(1)}index.html` : urlPath.slice(1);
}

const hosts = Object.entries(targets.hosts).sort((a, b) => new URL(b[1]).host.length - new URL(a[1]).host.length);
function sanitize(text) {
  let out = text;
  for (const [placeholder, url] of hosts) out = out.split(new URL(url).host).join(placeholder);
  return out.replace(/[A-Za-z0-9_-]{16,}/g, "<id>").replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "<email>").slice(0, 200);
}

function diff(served, expected) {
  let start = 0;
  while (start < served.length && start < expected.length && served[start] === expected[start]) start += 1;
  let end = 0;
  while (
    end < served.length - start &&
    end < expected.length - start &&
    served[served.length - 1 - end] === expected[expected.length - 1 - end]
  ) {
    end += 1;
  }
  const inserted = served.subarray(start, served.length - end);
  const removed = expected.subarray(start, expected.length - end);
  const text = (b) => (/[\x00-\x08]/.test(b.toString("latin1")) ? `<${b.length} binary bytes>` : sanitize(b.toString("utf8")));
  return {
    firstDiffAt: start,
    insertedBytes: inserted.length,
    removedBytes: removed.length,
    inserted: text(inserted),
    removed: text(removed),
    contextBefore: sanitize(expected.subarray(Math.max(0, start - 40), start).toString("utf8")),
  };
}

// A referenced script chunk is checked as well (path not recorded).
const rows = [];
let chunk = null;
for (const urlPath of PATHS) {
  const at = new Date().toISOString();
  const res = await fetch(new URL(urlPath, base), {
    redirect: "manual",
    headers: { "cache-control": "no-cache", pragma: "no-cache", "user-agent": "v1-integrity" },
  });
  const served = Buffer.from(await res.arrayBuffer());
  const row = { at, host: values.host, path: urlPath, status: res.status, contentType: res.headers.get("content-type") };
  if (res.status === 200 || res.status === 404) {
    const rel = expectedFile(urlPath, res.status);
    const file = path.join(dir, rel);
    row.expectedFile = rel;
    if (fs.existsSync(file)) {
      const expected = fs.readFileSync(file);
      row.identical = expected.equals(served);
      row.servedBytes = served.length;
      row.expectedBytes = expected.length;
      if (!row.identical) row.diff = diff(served, expected);
    } else {
      row.identical = null;
      row.note = "no deployed file at the expected path";
    }
    if (urlPath === "/en/" && res.status === 200) chunk = served.toString("utf8").match(/<script src="(\/_next\/static\/chunks\/[^"]+\.js)"/)?.[1];
  }
  rows.push(row);
}
if (chunk) {
  const res = await fetch(new URL(chunk, base), { redirect: "manual", headers: { "user-agent": "v1-integrity" } });
  const served = Buffer.from(await res.arrayBuffer());
  const file = path.join(dir, chunk.slice(1));
  rows.push({
    at: new Date().toISOString(),
    host: values.host,
    path: "<first /en/ script chunk>",
    status: res.status,
    identical: fs.existsSync(file) ? fs.readFileSync(file).equals(served) : null,
  });
}

const summary = {
  compared: rows.filter((r) => r.identical !== undefined && r.identical !== null).length,
  identical: rows.filter((r) => r.identical === true).length,
  modified: rows.filter((r) => r.identical === false).map((r) => r.path),
};
const output = JSON.stringify(
  { label: values.label, evidenceClass: "pending review", release: version.release, buildId: version.buildId, summary, rows },
  null,
  2,
);
const leaked = [...hosts.map(([, u]) => new URL(u).host), ...(targets.redactCheck ?? [])].filter((h) => h && output.includes(h));
if (leaked.length) throw new Error("Refusing to write: a real hostname or identifier survived redaction");
const out = path.join(here, "results", `${values.label}.json`);
fs.writeFileSync(out, output + "\n");
for (const r of rows) {
  console.log(`${r.status} ${r.path} ${r.identical === true ? "identical" : r.identical === false ? `MODIFIED +${r.diff?.insertedBytes ?? "?"}/-${r.diff?.removedBytes ?? "?"} at ${r.diff?.firstDiffAt ?? "?"}` : r.note ?? "-"}`);
}
console.log(`compared ${summary.compared}, identical ${summary.identical}, modified ${summary.modified.length}; written ${path.relative(process.cwd(), out)}`);
