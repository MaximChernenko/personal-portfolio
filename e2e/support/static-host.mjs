// The site specs' static host (story 6.6, Owner Decision 5): LOCAL and
// test-only, never host verification. Serves an option-B copy of the export
// (./csp-emulation.mjs) on 127.0.0.1 with V1's host rules (csp/serve.mjs):
// - a file answers 200;
// - a directory without its trailing slash gets a 301 to the slash form;
// - any other path answers 404 with the nearest locale's not-found body
//   (/en/* -> en/404.html, /uk/* -> uk/404.html, else 404.html), as the
//   Cloudflare Pages nearest-404.html lookup does;
// - every response carries the header-only `frame-ancestors 'none'`.
//
//   node e2e/support/static-host.mjs --src <export> --dir <copy> --port <n>
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { parseArgs } from "node:util";
import { HEADER_ONLY_POLICY, prepareOptionB } from "./csp-emulation.mjs";

const { values } = parseArgs({
  options: {
    src: { type: "string" },
    dir: { type: "string" },
    port: { type: "string" },
  },
});
if (!values.src || !values.dir || !values.port) {
  throw new Error("--src, --dir and --port are required");
}
const dir = path.resolve(values.dir);
prepareOptionB(path.resolve(values.src), dir);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function isFile(file) {
  return fs.existsSync(file) && fs.statSync(file).isFile();
}

function send(req, res, status, file, headers = {}) {
  const head = {
    "content-security-policy": HEADER_ONLY_POLICY,
    "cache-control": "no-store",
    ...headers,
  };
  if (file) {
    head["content-type"] =
      TYPES[path.extname(file)] ?? "application/octet-stream";
  }
  res.writeHead(status, head);
  res.end(file && req.method !== "HEAD" ? fs.readFileSync(file) : undefined);
}

http
  .createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://local");
    let urlPath;
    try {
      urlPath = decodeURIComponent(url.pathname);
    } catch {
      return send(req, res, 400, null);
    }
    const target = path.join(dir, urlPath);
    if (target !== dir && !target.startsWith(dir + path.sep)) {
      return send(req, res, 404, path.join(dir, "404.html"));
    }
    if (isFile(target)) return send(req, res, 200, target);
    if (isFile(path.join(target, "index.html"))) {
      if (!urlPath.endsWith("/")) {
        return send(req, res, 301, null, {
          location: `${url.pathname}/${url.search}`,
        });
      }
      return send(req, res, 200, path.join(target, "index.html"));
    }
    const locale = urlPath.match(/^\/(en|uk)\//)?.[1];
    return send(
      req,
      res,
      404,
      path.join(dir, locale ? `${locale}/404.html` : "404.html"),
    );
  })
  .listen(Number(values.port), "127.0.0.1", () => {
    console.log(
      `static host: ${values.dir} on http://127.0.0.1:${values.port}`,
    );
  });
