// Local static server emulating the documented host behaviour (LOCAL only):
// - every matching `_headers` rule applies; a repeated header name is joined
//   with ", " (Cloudflare Pages' documented merge);
// - a directory without a trailing slash gets a 301 to the slash form;
// - unknown paths get the nearest locale 404 body with status 404
//   (/en/* -> en/404.html, /uk/* -> uk/404.html, else 404.html), which is
//   what the Netlify _redirects rules and Cloudflare's nearest-404 lookup do;
// - `.txt` RSC payloads are text/plain, as both hosts serve them;
// - `_headers`, `_redirects` and csp-report.json are never served.
//
//   node csp/serve.mjs --option <none|A|B|C|C0> --port <n>   (generates csp/variants/<option>)
//   node csp/serve.mjs --dir <prepared dir> --port <n>
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { generate } from "./generate.mjs";
import { headersFor, parseHeaders } from "./headers-file.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const { values } = parseArgs({
  options: { option: { type: "string" }, dir: { type: "string" }, port: { type: "string" } },
});
let dir = values.dir ? path.resolve(values.dir) : null;
if (values.option) {
  dir = path.join(here, "variants", values.option);
  generate(values.option, dir);
}
if (!dir || !values.port) throw new Error("--option or --dir, and --port, are required");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".xml": "application/xml",
  ".woff2": "font/woff2",
};
const HIDDEN = new Set(["/_headers", "/_redirects", "/csp-report.json"]);

const headersFile = path.join(dir, "_headers");
const rules = fs.existsSync(headersFile) ? parseHeaders(fs.readFileSync(headersFile, "utf8")) : [];

function send(res, status, file, urlPath, extra = {}) {
  const headers = { ...Object.fromEntries(headersFor(rules, urlPath)), ...extra };
  if (file) headers["content-type"] = TYPES[path.extname(file)] ?? "application/octet-stream";
  res.writeHead(status, headers);
  res.end(file ? fs.readFileSync(file) : undefined);
}

http
  .createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, "http://local").pathname);
    const target = path.join(dir, urlPath);
    if ((target !== dir && !target.startsWith(dir + path.sep)) || HIDDEN.has(urlPath)) return send(res, 404, null, urlPath);
    if (fs.existsSync(target) && fs.statSync(target).isFile()) return send(res, 200, target, urlPath);
    if (fs.existsSync(path.join(target, "index.html"))) {
      if (!urlPath.endsWith("/")) return send(res, 301, null, urlPath, { location: `${urlPath}/` });
      return send(res, 200, path.join(target, "index.html"), urlPath);
    }
    const locale = urlPath.match(/^\/(en|uk)\//)?.[1];
    const notFound = path.join(dir, locale ? `${locale}/404.html` : "404.html");
    return send(res, 404, notFound, urlPath);
  })
  .listen(Number(values.port), "127.0.0.1", () => {
    console.log(`serving ${path.relative(process.cwd(), dir) || "."} on http://127.0.0.1:${values.port}`);
  });
