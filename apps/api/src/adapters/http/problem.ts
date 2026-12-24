// problem+json for every error response (story 5.1, RFC 9457 with the
// contracts registry's `code`). The body is `{ title, status, code }` only,
// `title` being the HTTP reason phrase; no exception text ever reaches it.
//
// Four paths produce error responses, and each ends here: the root error
// handler, the root 404 handler, `frameworkErrors` (an undecodable URL never
// reaches the error handler) and the root `onSend` backstop, which catches
// what a child plugin's own error handler or a handler sends directly. When an
// `onSend` hook after the backstop throws, the error handler writes the 500
// problem directly to the socket.
import { STATUS_CODES } from "node:http";
import {
  problemDocumentSchema,
  problemStatus,
  type FieldError,
  type ItemReferencedProblem,
  type ItemReferrer,
  type PreconditionReason,
  type ProblemCode,
  type StaleWriteProblem,
} from "@portfolio/contracts";
import type {
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
  RouteHandlerMethod,
} from "fastify";
import { formatEtag, type ItemVersion } from "./etag.js";
import { routePattern } from "./logging.js";
import { SECURITY_HEADERS } from "./security-headers.js";

export const PROBLEM_CONTENT_TYPE = "application/problem+json; charset=utf-8";

// The backstop parses error bodies up to this size; larger ones are replaced.
// The frame's own problems are far smaller, and a 422's errors are cut to fit.
export const MAX_CHECKED_BODY = 16 * 1024;

/**
 * The serialized problem document for a code. `detail` is one of our own
 * constant messages (a refused media upload's, story 15.1), never an
 * exception's or a request's text.
 */
export function problemBody(code: ProblemCode, detail?: string): string {
  const status = problemStatus(code);
  return JSON.stringify({
    title: STATUS_CODES[status] ?? "Error",
    status,
    code,
    ...(detail === undefined ? {} : { detail }),
  });
}

export function sendProblem(
  reply: FastifyReply,
  code: ProblemCode,
  detail?: string,
): FastifyReply {
  return reply
    .code(problemStatus(code))
    .type(PROBLEM_CONTENT_TYPE)
    .send(problemBody(code, detail));
}

/** A validation issue as Zod reports it: where, and what is wrong. */
export interface ValidationIssue {
  readonly path: readonly PropertyKey[];
  readonly message: string;
}

// Bounds for one field error. A segment or message may echo request text (an
// unknown key's name), and every character may need a six-character JSON
// escape, so one bounded error stays far below MAX_CHECKED_BODY: at most
// 32 × ~390 + ~1,550 characters.
const MAX_PATH_SEGMENTS = 32;
const MAX_SEGMENT_LENGTH = 64;
const MAX_MESSAGE_LENGTH = 256;

/** `text` cut to at most `max` code points, ending in "…" when cut. */
function bounded(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length <= max ? text : `${chars.slice(0, max - 1).join("")}…`;
}

function toFieldError({ path, message }: ValidationIssue): FieldError {
  return {
    // The outermost segments locate the field; deeper ones are dropped.
    path: path
      .slice(0, MAX_PATH_SEGMENTS)
      .map((key) =>
        typeof key === "number"
          ? key
          : bounded(
              typeof key === "symbol" ? (key.description ?? "") : key,
              MAX_SEGMENT_LENGTH,
            ),
      ),
    message: bounded(message || "Invalid value.", MAX_MESSAGE_LENGTH),
  };
}

/**
 * The 422 `validation_failed` problem with an `errors` member listing each
 * issue's `path` and `message`. Each error is bounded, and the list is cut
 * (never below one error) to fit the size the `onSend` backstop checks, so
 * the problem always passes it as sent.
 */
export function validationProblemBody(
  issues: readonly ValidationIssue[],
): string {
  const head = JSON.parse(problemBody("validation_failed")) as object;
  let errors = issues.map(toFieldError);
  let body = JSON.stringify({ ...head, errors });
  while (body.length > MAX_CHECKED_BODY && errors.length > 1) {
    errors = errors.slice(0, Math.floor(errors.length / 2));
    body = JSON.stringify({ ...head, errors });
  }
  return body;
}

export function sendValidationProblem(
  reply: FastifyReply,
  issues: readonly ValidationIssue[],
): FastifyReply {
  return reply
    .code(problemStatus("validation_failed"))
    .type(PROBLEM_CONTENT_TYPE)
    .send(validationProblemBody(issues));
}

/**
 * The 412 `precondition_failed` problem of a stale write (story 5.3,
 * `staleWriteProblemSchema`): the reason, the instant of the item's latest
 * change (database clock, RFC 3339 UTC; stories 5.6, 5.7) and
 * `savedFrom: null`, since no trustworthy save-origin source exists yet
 * (Owner Decision 2).
 */
export function staleWriteProblemBody(
  reason: PreconditionReason,
  savedAt: string,
): string {
  const problem: StaleWriteProblem = {
    title: STATUS_CODES[412] ?? "Precondition Failed",
    status: 412,
    code: "precondition_failed",
    reason,
    savedAt,
    savedFrom: null,
  };
  return JSON.stringify(problem);
}

/**
 * Sends the 412 with the item's current ETag (story 5.7): the version the
 * stale ETag was compared against, under the item lock. Conflict metadata,
 * not an authorization to retry; the body is unchanged.
 */
export function sendStaleWriteProblem(
  reply: FastifyReply,
  reason: PreconditionReason,
  savedAt: string,
  current: ItemVersion,
): FastifyReply {
  return reply
    .code(problemStatus("precondition_failed"))
    .header("etag", formatEtag(current.dbEpoch, current.editVersion))
    .type(PROBLEM_CONTENT_TYPE)
    .send(staleWriteProblemBody(reason, savedAt));
}

/**
 * Sends the 409 `item_referenced` of an Unpublish or a Delete (story 12.1),
 * naming each referring item by type and id, never by its content.
 */
export function sendReferencedProblem(
  reply: FastifyReply,
  referrers: readonly ItemReferrer[],
): FastifyReply {
  const problem: ItemReferencedProblem = {
    title: STATUS_CODES[409] ?? "Conflict",
    status: 409,
    code: "item_referenced",
    referrers: [...referrers],
  };
  return reply
    .code(problemStatus("item_referenced"))
    .type(PROBLEM_CONTENT_TYPE)
    .send(JSON.stringify(problem));
}

// PostgreSQL SQLSTATEs of a lock wait that ended without a write: the
// transaction was rolled back and the request is safe to retry.
const LOCK_FAILURES = new Set([
  "55P03", // lock_not_available: lock_timeout expired
  "40P01", // deadlock_detected: this transaction was the victim
]);

function numberProperty(error: unknown, key: string): number | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const value: unknown = (error as Record<string, unknown>)[key];
  return typeof value === "number" ? value : undefined;
}

function stringProperty(error: unknown, key: string): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const value: unknown = (error as Record<string, unknown>)[key];
  return typeof value === "string" ? value : undefined;
}

/**
 * Fastify's request errors map to their codes: schema validation and its
 * other 400s (malformed or empty JSON, bad content length) to
 * `validation_failed`, 413 to `payload_too_large`, 415 to
 * `unsupported_media_type`. A PostgreSQL lock timeout (55P03) or deadlock
 * (40P01), on any route, is `lock_timeout` (503, retryable). Anything else is
 * `internal_error`.
 */
export function toProblemCode(error: unknown): ProblemCode {
  const code = stringProperty(error, "code");
  const status = numberProperty(error, "statusCode");
  if (code !== undefined && LOCK_FAILURES.has(code)) return "lock_timeout";
  if (code === "FST_ERR_VALIDATION") return "validation_failed";
  if (status === 413) return "payload_too_large";
  if (status === 415) return "unsupported_media_type";
  if (status === 400 && code?.startsWith("FST_")) return "validation_failed";
  return "internal_error";
}

// Requests whose response already went through the backstop. An error
// reaching the error handler for one of them came from an `onSend` hook that
// runs after the backstop, and sending again would run that hook again.
const backstopped = new WeakSet<FastifyRequest>();

/**
 * The 500 problem written straight to the socket, bypassing `onSend` hooks
 * (and Fastify's fallback handler, which would echo the exception message).
 * Destroys the socket when headers are already out.
 */
function writeRawProblem(
  error: unknown,
  request: FastifyRequest,
  reply: FastifyReply,
): FastifyReply {
  try {
    request.log.error({ err: error }, "response hook failed");
  } catch {
    // Logging is best effort.
  }
  reply.hijack();
  const raw = reply.raw;
  if (raw.headersSent) {
    raw.destroy();
    return reply;
  }
  const body = problemBody("internal_error");
  // `onSend` is bypassed here, so the security headers are written directly.
  raw.writeHead(problemStatus("internal_error"), {
    ...SECURITY_HEADERS,
    "content-type": PROBLEM_CONTENT_TYPE,
    "content-length": Buffer.byteLength(body),
  });
  raw.end(body);
  return reply;
}

/** Root error handler. Logs constant messages and never throws. */
export function handleError(
  error: unknown,
  request: FastifyRequest,
  reply: FastifyReply,
): FastifyReply {
  if (backstopped.has(request)) return writeRawProblem(error, request, reply);
  let code: ProblemCode = "internal_error";
  try {
    code = toProblemCode(error);
    if (code === "internal_error") {
      request.log.error({ err: error }, "request failed");
    } else {
      request.log.info({ err: error }, "request rejected");
    }
  } catch {
    // Classification and logging are best effort; the response is not.
  }
  return sendProblem(reply, code);
}

/**
 * Root 404 handler, for `reply.callNotFound()` from a route; the route guard
 * itself answers unmatched requests with the same problem.
 */
export const handleNotFound: RouteHandlerMethod = (request, reply) => {
  request.log.info("route not found");
  return sendProblem(reply, "not_found");
};

// Pre-routing errors that mean no route matched: an undecodable URL, and a
// route parameter over find-my-way's length limit (414).
const UNMATCHED_ERRORS = new Set([
  "FST_ERR_BAD_URL",
  "FST_ERR_MAX_PARAM_LENGTH",
]);

/**
 * `frameworkErrors`: errors raised before routing, such as an undecodable
 * URL, which skip the error handler. The URL is never echoed.
 */
export function handleFrameworkError(
  error: unknown,
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  const code = UNMATCHED_ERRORS.has(stringProperty(error, "code") ?? "")
    ? "not_found"
    : toProblemCode(error);
  try {
    request.log.info({ err: error }, "request rejected before routing");
  } catch {
    // Logging is best effort.
  }
  // This reply skips the root `onSend` hooks, so it sets the security
  // headers itself.
  reply.headers(SECURITY_HEADERS);
  sendProblem(reply, code);
}

// The statuses that have exactly one generic code. 412 is absent on purpose:
// it needs a `reason`, so it is never synthesized.
const GENERIC_CODES: readonly ProblemCode[] = [
  "unauthenticated",
  "forbidden",
  "not_found",
  "conflict",
  "payload_too_large",
  "unsupported_media_type",
  "validation_failed",
  "precondition_required",
  "rate_limited",
];
const CODE_BY_STATUS: ReadonlyMap<number, ProblemCode> = new Map(
  GENERIC_CODES.map((code) => [problemStatus(code), code]),
);
function isProblemMediaType(value: unknown): boolean {
  const header = Array.isArray(value) ? value[0] : value;
  if (typeof header !== "string") return false;
  return (
    header.split(";")[0].trim().toLowerCase() === "application/problem+json"
  );
}

/**
 * A valid problem: problem+json, parses, passes `problemDocumentSchema`, and
 * its `status` equals the response status.
 */
export function isValidProblem(
  contentType: unknown,
  payload: unknown,
  status: number,
): boolean {
  if (!isProblemMediaType(contentType)) return false;
  let text: string;
  if (typeof payload === "string") text = payload;
  else if (Buffer.isBuffer(payload)) text = payload.toString("utf8");
  else return false;
  if (text.length > MAX_CHECKED_BODY) return false;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return false;
  }
  const result = problemDocumentSchema.safeParse(parsed);
  return result.success && result.data.status === status;
}

/** The code a non-problem error response is normalized to. */
export function codeForStatus(status: number): ProblemCode {
  return CODE_BY_STATUS.get(status) ?? "internal_error";
}

/** A web `Response` returned by a handler (any realm). */
function isWebResponse(payload: unknown): payload is Response {
  return Object.prototype.toString.call(payload) === "[object Response]";
}

function discard(payload: unknown): void {
  if (isWebResponse(payload)) {
    payload.body?.cancel().catch(() => undefined);
    return;
  }
  if (
    typeof payload === "object" &&
    payload !== null &&
    "destroy" in payload &&
    typeof payload.destroy === "function"
  ) {
    payload.destroy();
  }
}

/**
 * Root `onSend` backstop for status >= 400. A valid problem passes through
 * byte-identical; any other error body is discarded and replaced by the
 * status's generic problem (500 `internal_error` when the status has none).
 * A web `Response` carries its own status, which Fastify applies only after
 * `onSend`; an error `Response` is never a valid problem here.
 */
export async function problemBackstop(
  request: FastifyRequest,
  reply: FastifyReply,
  payload: unknown,
): Promise<unknown> {
  backstopped.add(request);
  const status = isWebResponse(payload) ? payload.status : reply.statusCode;
  if (status < 400) return payload;
  if (isValidProblem(reply.getHeader("content-type"), payload, status)) {
    return payload;
  }
  discard(payload);
  const code = codeForStatus(status);
  request.log.error(
    { method: request.method, route: routePattern(request) },
    "error response replaced by a problem document",
  );
  reply.removeHeader("content-length");
  reply.removeHeader("content-encoding");
  reply.code(problemStatus(code)).type(PROBLEM_CONTENT_TYPE);
  return problemBody(code);
}

/** Installs the error handler, the 404 handler and the backstop on the root. */
export function installProblemHandling(app: FastifyInstance): void {
  app.setErrorHandler(handleError);
  app.setNotFoundHandler(handleNotFound);
  app.addHook("onSend", problemBackstop);
}
