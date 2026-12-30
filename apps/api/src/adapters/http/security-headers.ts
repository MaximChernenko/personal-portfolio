// Security headers on every response (story 4.1; AD-13, AD-17, NFR-SEC-1):
// the static CMS, the API's JSON, and the guard's 401 and 404 problems alike.
// `X-Robots-Tag` keeps the CMS and API out of search indexes, which is never
// access control (AD-13).
//
// Story 8.1: the CSP is the full policy of the public site's option B
// (tooling/site-release/csp.mjs), ported, sent as a header with
// `frame-ancestors 'none'`. One policy for every response; `script-src`
// allows `'self'` plus the SHA-256 hashes of the inline scripts of the one
// CMS HTML file a route serves, which the route declares in its config
// (`scriptHashes`, set by cms-static.ts at load time). No handler chooses a
// header: the root `onSend` hook overwrites whatever a handler set, and
// every other response gets the policy with no hash. No `'unsafe-inline'`.
//
// Story 20.3: one route's PDF may be framed, by the CMS itself only, so the
// Owner sees the CV's first page (`framedPdf`, also declared in the route's
// config). That answer may load nothing. Any other answer of the route, its
// problems included, keeps the headers above.
import type { FastifyInstance, FastifyRequest } from "fastify";

declare module "fastify" {
  interface FastifyContextConfig {
    /**
     * The `sha256-…` sources of the inline scripts of the CMS HTML file the
     * route serves (story 8.1); absent on every other route.
     */
    scriptHashes?: readonly string[];
    /** The route's PDF may be framed by this origin (story 20.3). */
    framedPdf?: true;
  }
}

/** One CSP hash source: `sha256-` and a base64 SHA-256 digest (44 chars). */
const HASH_SOURCE = /^sha256-[A-Za-z0-9+/]{43}=$/;

/**
 * The CSP for a response whose document runs the inline scripts with these
 * hashes. Throws on a value that is not a SHA-256 hash source, so nothing
 * else can reach the header.
 */
export function contentSecurityPolicy(hashes: readonly string[] = []): string {
  for (const hash of hashes) {
    if (!HASH_SOURCE.test(hash)) {
      throw new Error("not a SHA-256 CSP hash source");
    }
  }
  return [
    "default-src 'self'",
    ["script-src 'self'", ...hashes.map((hash) => `'${hash}'`)].join(" "),
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "x-robots-tag": "noindex, nofollow",
  // The policy without any hash: no inline script runs.
  "content-security-policy": contentSecurityPolicy(),
};

/** In place of the same two headers, on a `framedPdf` route's PDF. */
export const FRAMED_PDF_HEADERS: Readonly<Record<string, string>> = {
  "x-frame-options": "SAMEORIGIN",
  "content-security-policy": "default-src 'none'; frame-ancestors 'self'",
};

/** The script hashes the matched route declares, or none. */
function routeScriptHashes(request: FastifyRequest): readonly string[] {
  return request.routeOptions.config?.scriptHashes ?? [];
}

/**
 * Adds the headers in a root `onSend` hook, so they reach every response sent
 * through Fastify, including those the route guard sends from `onRequest`.
 * A value set by a handler is overwritten: no route chooses its own.
 */
export function installSecurityHeaders(app: FastifyInstance): void {
  app.addHook("onSend", async (request, reply, payload) => {
    reply.headers(SECURITY_HEADERS);
    const hashes = routeScriptHashes(request);
    if (hashes.length > 0) {
      reply.header("content-security-policy", contentSecurityPolicy(hashes));
    }
    if (
      request.routeOptions.config?.framedPdf === true &&
      reply.getHeader("content-type") === "application/pdf"
    ) {
      reply.headers(FRAMED_PDF_HEADERS);
    }
    return payload;
  });
}
