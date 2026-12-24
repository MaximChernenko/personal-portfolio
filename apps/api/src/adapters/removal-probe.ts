// One anonymous question to the public site (story 12.1; AD-11): is this
// address gone? `GET ${PUBLIC_SITE_ORIGIN}<path>`, as a visitor asks it or,
// past the cache, with a query no cache has seen.
//
// The origin is configuration and the path the API's own (removal-check.ts):
// no request can name either, and a path that would leave the origin throws.
// Nothing is sent that identifies the API or opens Access: no credential, no
// cookie, and none of site-version.ts's headers. Redirects are not followed.
// The plain form carries no cache header either, or it would not see what a
// visitor sees.
//
// Only a 404 is `gone`. A 2xx is `reachable`, and so is a redirect, unless it
// leads to Cloudflare Access, which, like a 401 or 403, only says that this
// API may not look. Everything else is doubtful. No answer's body, header or
// address is kept, returned or logged.
import { randomUUID } from "node:crypto";
import type { Ask, ProbeAnswer, ProbeForm } from "#api/domain/removal-check.js";

export interface RemovalProbeSettings {
  /** PUBLIC_SITE_ORIGIN. */
  readonly origin: string;
  /** For tests: the stub site. */
  readonly fetch?: typeof fetch;
}

/** The address asked; throws for a path that is not one of the origin's. */
export function probeUrl(
  origin: string,
  path: string,
  form: ProbeForm,
): string {
  const url = new URL(path, origin);
  if (
    !path.startsWith("/") ||
    url.origin !== new URL(origin).origin ||
    url.pathname !== path ||
    url.search !== "" ||
    url.hash !== ""
  ) {
    throw new Error("a removal is checked on the public site's own paths only");
  }
  return form === "plain" ? url.href : `${url.href}?removal=${randomUUID()}`;
}

/** Cloudflare Access's own login, where it sends whoever it refuses. */
function leadsToAccess(location: string | null, from: string): boolean {
  if (location === null) return false;
  try {
    const { protocol, hostname } = new URL(location, from);
    return protocol === "https:" && hostname.endsWith(".cloudflareaccess.com");
  } catch {
    return false;
  }
}

function answerOf(response: Response, url: string): ProbeAnswer {
  const { status } = response;
  if (status === 404) return { kind: "gone" };
  if (status === 401 || status === 403) {
    return { kind: "doubtful", cause: "access" };
  }
  if (status >= 300 && status < 400) {
    return leadsToAccess(response.headers.get("location"), url)
      ? { kind: "doubtful", cause: "access" }
      : { kind: "reachable" };
  }
  if (status >= 200 && status < 300) return { kind: "reachable" };
  return {
    kind: "doubtful",
    cause: status >= 500 ? "server_error" : "unexpected",
  };
}

export function createRemovalProbe({
  origin,
  fetch: fetchImpl = fetch,
}: RemovalProbeSettings): Ask {
  return async (path, form, timeoutMs) => {
    const url = probeUrl(origin, path, form);
    let response: Response;
    try {
      response = await fetchImpl(url, {
        method: "GET",
        headers: { accept: "*/*", "user-agent": "portfolio-api" },
        redirect: "manual",
        credentials: "omit",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      return { kind: "doubtful", cause: "no_answer" };
    }
    await response.body?.cancel().catch(() => undefined);
    return answerOf(response, url);
  };
}
