// SP-F2 (6.8) disposable gzip reverse proxy, Owner Decision 1. Node built-ins
// only. Sits in front of the unchanged option-B static host
// (e2e/support/static-host.mjs) so Lighthouse sees a compressed wire.
//
// It forwards every request unchanged and returns the upstream status and
// every upstream header (CSP, cache-control, content-type, location) as is.
// For a compressible body, when the client accepts gzip, it gzips the body at
// level 6, adds `Content-Encoding: gzip` and `Vary: Accept-Encoding`, and
// drops `Content-Length`. Nothing else changes: 301 slash redirects and the
// nearest-locale 404 bodies pass through with their status.
//
//   node proxy.mjs --port 3400 --upstream 3401
import http from "node:http";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import zlib from "node:zlib";

export const GZIP_LEVEL = 6;

/** Text types a static host compresses; fonts and images are left alone. */
export function compressible(contentType) {
  const type = String(contentType ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  return (
    type.startsWith("text/") ||
    type === "application/javascript" ||
    type === "application/json" ||
    type === "image/svg+xml"
  );
}

function acceptsGzip(header) {
  return String(header ?? "")
    .split(",")
    .some((token) => {
      const [coding, ...params] = token.trim().toLowerCase().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      return coding.trim() === "gzip" && (!q || Number(q.slice(2)) > 0);
    });
}

export function startProxy({ port, upstream, host = "127.0.0.1" }) {
  const server = http.createServer((req, res) => {
    const upstreamReq = http.request(
      {
        host,
        port: upstream,
        method: req.method,
        path: req.url,
        headers: req.headers,
      },
      (up) => {
        const chunks = [];
        up.on("data", (chunk) => chunks.push(chunk));
        up.on("end", () => {
          const body = Buffer.concat(chunks);
          const headers = { ...up.headers };
          const encode =
            req.method !== "HEAD" &&
            body.length > 0 &&
            !headers["content-encoding"] &&
            compressible(headers["content-type"]) &&
            acceptsGzip(req.headers["accept-encoding"]);
          if (!encode) {
            res.writeHead(up.statusCode ?? 502, headers);
            res.end(body);
            return;
          }
          const gz = zlib.gzipSync(body, { level: GZIP_LEVEL });
          delete headers["content-length"];
          delete headers["transfer-encoding"];
          headers["content-encoding"] = "gzip";
          headers.vary = headers.vary
            ? `${headers.vary}, Accept-Encoding`
            : "Accept-Encoding";
          res.writeHead(up.statusCode ?? 502, headers);
          res.end(gz);
        });
      },
    );
    upstreamReq.on("error", (error) => {
      res.writeHead(502, { "content-type": "text/plain" });
      res.end(`proxy: upstream error ${error.message}`);
    });
    req.pipe(upstreamReq);
  });
  return new Promise((resolve) => {
    server.listen(port, host, () => resolve(server));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({
    options: { port: { type: "string" }, upstream: { type: "string" } },
  });
  if (!values.port || !values.upstream) {
    throw new Error("--port and --upstream are required");
  }
  await startProxy({
    port: Number(values.port),
    upstream: Number(values.upstream),
  });
  console.log(
    `gzip-${GZIP_LEVEL} proxy: http://127.0.0.1:${values.port} -> :${values.upstream}`,
  );
}
