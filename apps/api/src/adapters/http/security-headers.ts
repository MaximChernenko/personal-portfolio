// Security headers on every response (story 4.1; AD-13, AD-17, NFR-SEC-1):
// the static CMS, the API's JSON, and the guard's 401 and 404 problems alike.
// The CSP sets only directives that no CMS script decision depends on; the
// CMS script policy is story 8.1's. `X-Robots-Tag` keeps the CMS and API out
// of search indexes, which is never access control (AD-13).
import type { FastifyInstance } from "fastify";

export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "x-robots-tag": "noindex, nofollow",
  "content-security-policy":
    "base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
};

/**
 * Adds the headers in a root `onSend` hook, so they reach every response sent
 * through Fastify, including those the route guard sends from `onRequest`.
 * A value set by a handler is overwritten: no route chooses its own.
 */
export function installSecurityHeaders(app: FastifyInstance): void {
  app.addHook("onSend", async (_request, reply, payload) => {
    reply.headers(SECURITY_HEADERS);
    return payload;
  });
}
