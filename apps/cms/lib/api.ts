// The CMS's one way to call the API (story 8.1). Same-origin `fetch` with the
// browser's default cookie handling (the session lives only in the HttpOnly
// cookie), `cache: "no-store"`, and the fixed CSRF header (AD-14, story 7.4)
// on every request that is not a GET, the bodyless sign-out included. Every
// response is validated with a `@portfolio/contracts` schema and reduced to
// one result; the caller decides what each means on its page. In
// particular a 401 is only reported, never handled here: the page chooses
// (the list falls back to the sign-in gate, story 8.3's editor keeps its
// content).
//
// Story 8.3 adds the editor's needs: PUT, extra request headers (If-Match),
// the response's ETag on a success, and the results a write can end in. The
// split that matters for a write is whether its outcome is known: every
// valid problem document the API answers with (a 4xx, or the 503
// `lock_timeout`) means the request wrote nothing; `unavailable` (a failed
// fetch, any other 5xx, an invalid body) means the outcome is unknown.
import {
  CSRF_HEADER,
  fieldErrorSchema,
  itemReferencedProblemSchema,
  sitePublicationSchema,
  problemDocumentSchema,
  staleWriteProblemSchema,
  type FieldError,
  type ItemReferrer,
  type PreconditionReason,
  type ProblemCode,
  type ProblemDocument,
  type SitePublication,
} from "@portfolio/contracts";

/** What the CMS needs of a contracts (Zod) schema. */
export interface ResponseSchema<T> {
  safeParse(value: unknown): { success: true; data: T } | { success: false };
}

export type ApiResult<T> =
  /** A 2xx with a valid body; `etag` is the response's `ETag`, when sent. */
  | { readonly kind: "ok"; readonly data: T; readonly etag?: string }
  /** 401: no session, or the credentials were refused. */
  | { readonly kind: "unauthenticated" }
  /**
   * 429: throttled or locked. `retryAfter` is the `Retry-After` seconds,
   * or `null` when the header is missing or not a positive integer.
   */
  | { readonly kind: "rate_limited"; readonly retryAfter: number | null }
  /** 404 `not_found`: no such item. */
  | { readonly kind: "not_found" }
  /**
   * 422 `validation_failed`: nothing was saved. `errors` are the field
   * errors the problem carried; empty when it carried none.
   */
  | { readonly kind: "invalid"; readonly errors: readonly FieldError[] }
  /**
   * 412 `precondition_failed`: the item changed since the If-Match version;
   * nothing was saved. `savedAt` is when, if the problem said so; `etag` is
   * the current version's `ETag` the 412 carried (story 8.5: the If-Match of
   * a confirmed [Keep my version]), or `null` when it carried none.
   */
  | {
      readonly kind: "stale";
      readonly reason: PreconditionReason;
      readonly savedAt: string | null;
      readonly etag: string | null;
    }
  /**
   * Any other valid problem document for its status (403, 409, 428, 503
   * `lock_timeout` …): the API refused the request and wrote nothing.
   * `code` tells refusals of one status apart (story 9.12: a 409
   * `conflict` or `nda_publish_blocked`). `referrers`: the items an
   * `item_referenced` 409 names (story 12.1).
   */
  | {
      readonly kind: "rejected";
      readonly status: number;
      readonly code: ProblemCode;
      readonly referrers?: readonly ItemReferrer[];
    }
  /**
   * 413: the request body is over the size limit (the API's
   * `payload_too_large` problem, or a 413 from anything in front of it);
   * nothing was written.
   */
  | { readonly kind: "too_large" }
  /**
   * The request failed, the service failed, or the response was not valid:
   * for a write, its outcome is unknown.
   */
  | { readonly kind: "unavailable" };

export interface ApiRequest<T> {
  readonly method: "GET" | "POST" | "PUT" | "DELETE";
  /** A same-origin path, e.g. `/api/projects`. */
  readonly path: string;
  /** Validates a 2xx body. */
  readonly schema: ResponseSchema<T>;
  /** Sent as JSON; omitted for a bodyless request. */
  readonly body?: unknown;
  /** Extra request headers, e.g. `If-Match`. */
  readonly headers?: Readonly<Record<string, string>>;
}

/** The empty body of a 204 (a Delete, story 12.1). */
export const NO_CONTENT: ResponseSchema<null> = {
  safeParse: (value) =>
    value === undefined ? { success: true, data: null } : { success: false },
};

/** The headers of a request: the CSRF header on anything but GET. */
export function requestHeaders(
  method: string,
  hasBody: boolean,
): Record<string, string> {
  return {
    ...(method === "GET" ? {} : { [CSRF_HEADER.name]: CSRF_HEADER.value }),
    ...(hasBody ? { "content-type": "application/json" } : {}),
  };
}

const RETRY_SECONDS = /^[0-9]{1,7}$/;

/** `Retry-After` as positive whole seconds, else `null`. */
export function retryAfterSeconds(value: string | null): number | null {
  if (value === null || !RETRY_SECONDS.test(value.trim())) return null;
  const seconds = Number(value.trim());
  return seconds > 0 ? seconds : null;
}

/** Reads a body as JSON; `undefined` when it is not JSON. */
async function jsonBody(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown;
  } catch {
    return undefined;
  }
}

/** The body as a problem document for this status, else `undefined`. */
function problemFor(
  body: unknown,
  status: number,
): ProblemDocument | undefined {
  const parsed = problemDocumentSchema.safeParse(body);
  return parsed.success && parsed.data.status === status
    ? parsed.data
    : undefined;
}

/** A 422's `errors` member: every entry valid, else none. */
function fieldErrors(body: unknown): readonly FieldError[] {
  const errors = (body as { errors?: unknown }).errors;
  if (!Array.isArray(errors)) return [];
  const parsed = errors.map((error) => fieldErrorSchema.safeParse(error));
  return parsed.every((result) => result.success)
    ? parsed.map((result) => result.data as FieldError)
    : [];
}

/** The result a response stands for. */
export async function resultOf<T>(
  response: Response,
  schema: ResponseSchema<T>,
): Promise<ApiResult<T>> {
  const body = await jsonBody(response);
  if (response.ok) {
    const parsed = schema.safeParse(body);
    if (!parsed.success) return { kind: "unavailable" };
    const etag = response.headers.get("etag") ?? undefined;
    return { kind: "ok", data: parsed.data, etag };
  }
  // Refused before any handler ran, whoever answered: nothing was written.
  if (response.status === 413) return { kind: "too_large" };
  const problem = problemFor(body, response.status);
  if (problem === undefined) return { kind: "unavailable" };
  switch (problem.code) {
    case "unauthenticated":
    case "session_expired":
      return { kind: "unauthenticated" };
    case "rate_limited":
      return {
        kind: "rate_limited",
        retryAfter: retryAfterSeconds(response.headers.get("retry-after")),
      };
    case "not_found":
      return { kind: "not_found" };
    case "validation_failed":
      return { kind: "invalid", errors: fieldErrors(body) };
    case "precondition_failed": {
      const stale = staleWriteProblemSchema.safeParse(body);
      return {
        kind: "stale",
        // `problemDocumentSchema` requires the reason on this code.
        reason: problem.reason as PreconditionReason,
        savedAt: stale.success ? stale.data.savedAt : null,
        etag: response.headers.get("etag"),
      };
    }
    case "internal_error":
    case "upstream_unavailable":
      // A server failure: whatever it was doing may have finished.
      return { kind: "unavailable" };
    case "item_referenced": {
      const referenced = itemReferencedProblemSchema.safeParse(body);
      return {
        kind: "rejected",
        status: response.status,
        code: problem.code,
        ...(referenced.success ? { referrers: referenced.data.referrers } : {}),
      };
    }
    default:
      return { kind: "rejected", status: response.status, code: problem.code };
  }
}

/** Sends one request; never throws. */
export async function apiRequest<T>(
  { method, path, schema, body, headers }: ApiRequest<T>,
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetchImpl(path, {
      method,
      cache: "no-store",
      headers: {
        ...requestHeaders(method, body !== undefined),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    return { kind: "unavailable" };
  }
  return resultOf(response, schema);
}

/**
 * `GET /api/site/publication` (story 9.12): the public site's origin and
 * every live item's visibility status and every removal's, derived by the API.
 */
export function readPublication(
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<SitePublication>> {
  return apiRequest(
    {
      method: "GET",
      path: "/api/site/publication",
      schema: sitePublicationSchema,
    },
    fetchImpl,
  );
}

/**
 * `POST /api/site/removals/:id/check` (story 12.1), bodyless: the API asks
 * every public address of the withdrawn Project, for up to a minute, then
 * answers every status as the GET does. It takes nothing but the id.
 */
export function checkRemoval(
  id: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<SitePublication>> {
  return apiRequest(
    {
      method: "POST",
      path: `/api/site/removals/${encodeURIComponent(id)}/check`,
      schema: sitePublicationSchema,
    },
    fetchImpl,
  );
}

/**
 * `POST /api/site/rebuild` (story 9.12), bodyless: one deploy-site dispatch
 * of what is already published, then every status as the GET answers it.
 * Sent once per press; never repeated on its own.
 */
export function rebuildSite(
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<SitePublication>> {
  return apiRequest(
    {
      method: "POST",
      path: "/api/site/rebuild",
      schema: sitePublicationSchema,
    },
    fetchImpl,
  );
}
