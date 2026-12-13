// The CSRF guard (story 7.4; AD-14, Owner Decision 1). One rule for every
// state-changing request on a cookie-authenticated route: any method but GET
// and HEAD (so POST, PUT, PATCH and DELETE) on an `owner` route or on a
// `public` route under `/api/auth`. Such a request is refused with
// `403 forbidden` unless all three hold:
//
// - `Origin` equals the configured AUTH_ORIGIN exactly (a missing, `null` or
//   repeated `Origin` is refused);
// - `Sec-Fetch-Site` is not `cross-site`;
// - the fixed custom header (`CSRF_HEADER`, packages/contracts) is present
//   with its fixed value, exactly once.
//
// Better Auth's own origin check runs only when the forwarded request has a
// cookie, Fetch Metadata or Origin/Referer, so a sign-in that sends none of
// them would skip it; this guard closes that gap and stays in front of it as
// a second layer.
//
// The guard only refuses. Passing it grants nothing: the route guard
// (policies.ts) still applies the route's policy, the owner check included,
// and the framework's checks still run. It reads headers only, so a refusal
// happens before the owner check and before any database work. `export`
// routes (bearer credential, no cookie) and `GET`/`HEAD` requests are exempt;
// no GET route changes state (route-policies.test.ts keeps the inventory).
import { CSRF_HEADER } from "@portfolio/contracts";
import type { IncomingHttpHeaders } from "node:http";

/** The prefix of the cookie-authenticated `public` routes (Better Auth's mount). */
export const CSRF_PUBLIC_PREFIX = "/api/auth/";

const SAFE_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD"]);

/** Whether the guard applies to a request of `method` on a route. */
export function csrfGuarded(
  method: string,
  route: { readonly policy: string; readonly url: string },
): boolean {
  if (SAFE_METHODS.has(method.toUpperCase())) return false;
  if (route.policy === "owner") return true;
  return route.policy === "public" && route.url.startsWith(CSRF_PUBLIC_PREFIX);
}

/** The one value of a header, or `undefined` when it is absent or repeated. */
function single(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/**
 * Whether a guarded request passes: exact `Origin`, no cross-site Fetch
 * Metadata, and the custom header. `origin` is AUTH_ORIGIN.
 */
export function csrfAllowed(
  headers: IncomingHttpHeaders,
  origin: string,
): boolean {
  if (single(headers.origin) !== origin) return false;
  const site = headers["sec-fetch-site"];
  if (site !== undefined) {
    // Node joins a repeated header with ", ": every part counts.
    const values = [site].flat().flatMap((value) => value.split(","));
    if (values.some((value) => value.trim().toLowerCase() === "cross-site")) {
      return false;
    }
  }
  return single(headers[CSRF_HEADER.name]) === CSRF_HEADER.value;
}
