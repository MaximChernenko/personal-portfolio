// The CMS's one way to call the API (story 8.1). Same-origin `fetch` with the
// browser's default cookie handling (the session lives only in the HttpOnly
// cookie), `cache: "no-store"`, and the fixed CSRF header (AD-14, story 7.4)
// on every request that is not a GET, the bodyless sign-out included. Every
// response is validated with a `@portfolio/contracts` schema and reduced to
// one of four results; the caller decides what each means on its page. In
// particular a 401 is only reported, never handled here: the page chooses
// (the list falls back to the sign-in gate, story 8.3's editor keeps its
// content).
import {
  CSRF_HEADER,
  problemDocumentSchema,
  type ProblemCode,
} from "@portfolio/contracts";

/** What the CMS needs of a contracts (Zod) schema. */
export interface ResponseSchema<T> {
  safeParse(value: unknown): { success: true; data: T } | { success: false };
}

export type ApiResult<T> =
  | { readonly kind: "ok"; readonly data: T }
  /** 401: no session, or the credentials were refused. */
  | { readonly kind: "unauthenticated" }
  /**
   * 429: throttled or locked. `retryAfter` is the `Retry-After` seconds,
   * or `null` when the header is missing or not a positive integer.
   */
  | { readonly kind: "rate_limited"; readonly retryAfter: number | null }
  /** The request failed, the service failed, or the response was not valid. */
  | { readonly kind: "unavailable" };

export interface ApiRequest<T> {
  readonly method: "GET" | "POST";
  /** A same-origin path, e.g. `/api/projects`. */
  readonly path: string;
  /** Validates a 2xx body. */
  readonly schema: ResponseSchema<T>;
  /** Sent as JSON; omitted for a bodyless request. */
  readonly body?: unknown;
}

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

/** Whether a body is the problem document of `code` for this status. */
function isProblem(body: unknown, status: number, codes: ProblemCode[]) {
  const parsed = problemDocumentSchema.safeParse(body);
  return (
    parsed.success &&
    parsed.data.status === status &&
    codes.includes(parsed.data.code)
  );
}

/** The result a response stands for. */
export async function resultOf<T>(
  response: Response,
  schema: ResponseSchema<T>,
): Promise<ApiResult<T>> {
  const body = await jsonBody(response);
  if (response.ok) {
    const parsed = schema.safeParse(body);
    return parsed.success
      ? { kind: "ok", data: parsed.data }
      : { kind: "unavailable" };
  }
  if (
    response.status === 401 &&
    isProblem(body, 401, ["unauthenticated", "session_expired"])
  ) {
    return { kind: "unauthenticated" };
  }
  if (response.status === 429 && isProblem(body, 429, ["rate_limited"])) {
    return {
      kind: "rate_limited",
      retryAfter: retryAfterSeconds(response.headers.get("retry-after")),
    };
  }
  return { kind: "unavailable" };
}

/** Sends one request; never throws. */
export async function apiRequest<T>(
  { method, path, schema, body }: ApiRequest<T>,
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetchImpl(path, {
      method,
      cache: "no-store",
      headers: requestHeaders(method, body !== undefined),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    return { kind: "unavailable" };
  }
  return resultOf(response, schema);
}
