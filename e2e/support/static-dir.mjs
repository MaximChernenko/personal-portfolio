// A plain static server for the CMS specs (story 4.1): LOCAL and test-only.
// The CMS is a static export that the API serves in deployment; serving the
// export directly keeps the browser tests independent of the API and its
// database. Same URL shape as the API's CMS routes: a file at its path,
// `<dir>/index.html` at `/<dir>/`, anything else 404. Read from disk per
// request, so it never serves outside `--dir`.
//
//   node e2e/support/static-dir.mjs --dir <export> --port <n>
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    dir: { type: "string" },
    port: { type: "string" },
  },
});
if (!values.dir || !values.port) {
  throw new Error("--dir and --port are required");
}
const dir = path.resolve(values.dir);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function isFile(file) {
  return fs.existsSync(file) && fs.statSync(file).isFile();
}

http
  .createServer((req, res) => {
    let urlPath;
    try {
      urlPath = decodeURIComponent(
        new URL(req.url ?? "/", "http://local").pathname,
      );
    } catch {
      res.writeHead(400).end();
      return;
    }
    const target = path.join(
      dir,
      urlPath.endsWith("/") ? `${urlPath}index.html` : urlPath,
    );
    const inside = target.startsWith(dir + path.sep);
    // A directory path without its slash, or index.html by name, is not a
    // CMS URL (the API serves neither).
    if (
      !inside ||
      !isFile(target) ||
      (!urlPath.endsWith("/") && path.basename(target) === "index.html")
    ) {
      res
        .writeHead(404, { "content-type": "text/plain; charset=utf-8" })
        .end("Not found");
      return;
    }
    res.writeHead(200, {
      "content-type": TYPES[path.extname(target)] ?? "application/octet-stream",
      "cache-control": "no-store",
    });
    res.end(req.method === "HEAD" ? undefined : fs.readFileSync(target));
  })
  .listen(Number(values.port), "127.0.0.1", () => {
    console.log(`static dir: ${values.dir} on http://127.0.0.1:${values.port}`);
  });
