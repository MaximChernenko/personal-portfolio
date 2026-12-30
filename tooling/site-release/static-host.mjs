// A local static host with V1's Cloudflare Pages rules (csp/serve.mjs, story
// 6.6): LOCAL emulation, never host verification.
// - a file answers 200;
// - a directory without its trailing slash gets a 301 to the slash form;
// - any other path answers 404 with the nearest locale's not-found body
//   (/en/* -> en/404.html, /uk/* -> uk/404.html, else 404.html), as the Pages
//   nearest-404.html lookup does;
// - every response carries the header-only `frame-ancestors 'none'`.
// Used by the site specs (e2e/support/static-host.mjs) and the release's
// accessibility gate (./verify.mjs).
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { HEADER_ONLY_POLICY } from "./csp.mjs";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".xml": "application/xml",
  ".pdf": "application/pdf",
};

function isFile(file) {
  return fs.existsSync(file) && fs.statSync(file).isFile();
}

/** An unstarted http.Server serving `dir` (absolute) with the rules above. */
export function createStaticHost(dir) {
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

  return http.createServer((req, res) => {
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
  });
}
