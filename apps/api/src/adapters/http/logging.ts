// Logging contract (story 5.1). Every log line is JSON, and the only things
// that reach it are allowlisted:
//
// - `req`: request id, method and the matched route pattern (the path without
//   the query string when no route matched). No headers, body, query, cookies
//   or IP.
// - `res`: status code only.
// - `err`: the error's type, a safe `code` and its stack frames. An exception's
//   message is a free-text channel no key-based redactor can clean, so it is
//   never logged: not as a field, not in the stack's message line, not as the
//   line's `msg`. `cause` contributes its type and code only.
// - Everything else passes `redactSensitive`, which censors values under
//   sensitive keys at any depth.
//
// A detail needed for debugging is logged deliberately, as a named,
// non-sensitive field, never by logging an error message.
import { types } from "node:util";
import type { FastifyBaseLogger, FastifyServerOptions } from "fastify";

/** Where log lines go; tests capture them, production writes to stdout. */
export interface LogStream {
  write(line: string): void;
}

/** Fastify's `logger` option object (Fastify's and pino's options). */
export type LoggerOptions = Exclude<
  FastifyServerOptions["logger"],
  boolean | undefined
>;

export const CENSOR = "[Redacted]";
/** `msg` of a line that carries an error but no message of its own. */
export const ERROR_LOGGED = "error logged";

const SENSITIVE_TERMS = [
  "password",
  "passwd",
  "secret",
  "token",
  "cookie",
  "authorization",
  "totp",
  "backupcode",
  "recoverycode",
  "apikey",
  "credential",
  "privatekey",
  "session",
  "jwt",
  "bearer",
  "connectionstring",
  "databaseurl",
  // Story 9.12: the Access service token's headers and configuration
  // (CF-Access-Client-Id / -Secret, SITE_ACCESS_CLIENT_ID / _SECRET); the
  // dispatch token's GITHUB_DISPATCH_TOKEN and `authorization` match above.
  "cfaccess",
  "accessclient",
];
const MAX_DEPTH = 8;
const SAFE_CODE = /^[A-Za-z0-9_.-]{1,64}$/;
const SAFE_TYPE = /^[A-Za-z_$][A-Za-z0-9_$]{0,63}$/;
const STACK_FRAME = /^\s+at /;
// Top-level keys that pino hands to the allowlist serializers below.
const SERIALIZED_KEYS = new Set(["req", "res", "err"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** An Error from this realm or another (`vm`, workers). */
function isError(value: unknown): value is Error {
  return value instanceof Error || types.isNativeError(value);
}

/**
 * Case- and separator-insensitive: `x-auth-token`, `recoveryCodes` and
 * `TOTP_SECRET` all match. `otp` matches as a word or at either end of the
 * key, so `footprint` does not.
 */
export function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (SENSITIVE_TERMS.some((term) => normalized.includes(term))) return true;
  if (/^otps?|otps?$/.test(normalized)) return true;
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .some((word) => word === "otp" || word === "otps");
}

function redactValue(
  value: unknown,
  ancestors: Set<object>,
  depth: number,
): unknown {
  if (!isRecord(value)) return value;
  if (isError(value)) return serializeError(value);
  if (ancestors.has(value)) return "[Circular]";
  if (depth >= MAX_DEPTH) return "[Truncated]";
  // What JSON would write for an object with `toJSON` (dates, buffers), redacted.
  if (!Array.isArray(value) && typeof value.toJSON === "function") {
    let json: unknown;
    try {
      json = value.toJSON();
    } catch {
      return "[Unserializable]";
    }
    ancestors.add(value);
    try {
      return redactValue(json, ancestors, depth + 1);
    } finally {
      ancestors.delete(value);
    }
  }
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map((item) => redactValue(item, ancestors, depth + 1));
    }
    const copy: Record<string, unknown> = {};
    for (const key of Object.keys(value)) {
      copy[key] = isSensitiveKey(key)
        ? CENSOR
        : redactValue(value[key], ancestors, depth + 1);
    }
    return copy;
  } finally {
    ancestors.delete(value);
  }
}

/**
 * pino's `formatters.log`: a redacted copy of the logged object (never a
 * mutation). Values under sensitive keys become `[Redacted]` at any depth,
 * through arrays, cycles and depth safely. The top-level `req`, `res` and `err`
 * are left for their allowlist serializers; an Error anywhere else is replaced
 * by the `err` allowlist.
 */
export function redactSensitive(
  object: Record<string, unknown>,
): Record<string, unknown> {
  const ancestors = new Set<object>([object]);
  const copy: Record<string, unknown> = {};
  for (const key of Object.keys(object)) {
    const value = object[key];
    if (isSensitiveKey(key)) copy[key] = CENSOR;
    else if (SERIALIZED_KEYS.has(key)) copy[key] = value;
    else copy[key] = redactValue(value, ancestors, 1);
  }
  return copy;
}

export interface SerializedCause {
  type: string;
  code?: string;
}

export interface SerializedError extends SerializedCause {
  stack?: string;
  cause?: SerializedCause;
}

function errorType(error: object): string {
  const name: unknown = error.constructor?.name;
  return typeof name === "string" && SAFE_TYPE.test(name) ? name : "Error";
}

function safeCode(error: object): string | undefined {
  const code: unknown = (error as { code?: unknown }).code;
  return typeof code === "string" && SAFE_CODE.test(code) ? code : undefined;
}

function describeCause(cause: unknown): SerializedCause {
  if (!isError(cause)) return { type: typeof cause };
  const code = safeCode(cause);
  return code === undefined
    ? { type: errorType(cause) }
    : { type: errorType(cause), code };
}

/**
 * The stack's frames only. The header (`Name: message`, possibly several
 * lines) is skipped by its line count, and only the trailing run of `at`
 * lines is kept, so a message line shaped like a frame is still dropped.
 */
function stackFrames(error: Error): string | undefined {
  const stack: unknown = error.stack;
  if (typeof stack !== "string") return undefined;
  const lines = stack.split("\n");
  const header = Error.prototype.toString.call(error).split("\n").length;
  const frames: string[] = [];
  for (let i = lines.length - 1; i >= header; i -= 1) {
    if (!STACK_FRAME.test(lines[i])) break;
    frames.unshift(lines[i].trim());
  }
  return frames.length > 0 ? frames.join("\n") : undefined;
}

/**
 * The `err` serializer (never pino's standard one): `type` (constructor
 * name), `code` when it matches `^[A-Za-z0-9_.-]{1,64}$`, stack frames, and
 * the cause's type and code. The message and every other property are
 * dropped. Total: it never throws.
 */
export function serializeError(error: unknown): SerializedError {
  try {
    if (!isError(error)) return { type: typeof error };
    const serialized: SerializedError = { type: errorType(error) };
    const code = safeCode(error);
    if (code !== undefined) serialized.code = code;
    const stack = stackFrames(error);
    if (stack !== undefined) serialized.stack = stack;
    if (error.cause !== undefined) {
      serialized.cause = describeCause(error.cause);
    }
    return serialized;
  } catch {
    return { type: "Error" };
  }
}

interface LoggedRequest {
  id?: unknown;
  method?: unknown;
  url?: unknown;
  is404?: unknown;
  routeOptions?: { url?: unknown };
}

/**
 * The matched route pattern (`/api/items/:id`), or the path without its query
 * string when no route matched.
 */
export function routePattern(request: LoggedRequest): string | undefined {
  const pattern = request.is404 ? undefined : request.routeOptions?.url;
  if (typeof pattern === "string") return pattern;
  if (typeof request.url !== "string") return undefined;
  const query = request.url.indexOf("?");
  return query === -1 ? request.url : request.url.slice(0, query);
}

/** The `req` serializer: id, method and route pattern only. */
export function serializeRequest(request: unknown): Record<string, unknown> {
  try {
    if (!isRecord(request)) return {};
    const logged = request as LoggedRequest;
    return {
      id: logged.id,
      method: logged.method,
      route: routePattern(logged),
    };
  } catch {
    return {};
  }
}

/** The `res` serializer: status code only, and only when it is a number. */
export function serializeResponse(reply: unknown): Record<string, unknown> {
  if (!isRecord(reply)) return {};
  const statusCode: unknown = (reply as { statusCode?: unknown }).statusCode;
  return typeof statusCode === "number" ? { statusCode } : {};
}

/**
 * The error a log call carries, as pino sees it: the first argument when it
 * is an error, else a truthy `err` property. `undefined` when there is none.
 */
function carriedError(first: unknown): { message?: unknown } | undefined {
  if (isError(first)) return first;
  if (!isRecord(first) || !first.err) return undefined;
  return isRecord(first.err) ? first.err : {};
}

/**
 * pino's `logMethod` hook. A line that carries an error gets the constant
 * message when it has no string message (pino would fall back to
 * `err.message`) or when its message is that error's message (Fastify's own
 * default-handler lines pass `error.message`).
 */
export function withholdErrorMessage(args: unknown[]): unknown[] {
  const error = carriedError(args[0]);
  if (error === undefined) return args;
  const message = args[1];
  let own: unknown;
  try {
    own = error.message;
  } catch {
    own = undefined;
  }
  if (typeof message !== "string" || message === own) {
    return [args[0], ERROR_LOGGED, ...args.slice(2)];
  }
  return args;
}

/** Fastify `logger` options implementing the logging contract. */
export function loggerOptions(stream?: LogStream): LoggerOptions {
  // Fastify's type assumes pino's standard `err` shape (with `message`);
  // dropping the message is the point of this serializer.
  const serializers = {
    req: serializeRequest,
    res: serializeResponse,
    err: serializeError,
  } as unknown as LoggerOptions["serializers"];
  return {
    level: "info",
    serializers,
    // pino applies `formatters.bindings` to the root logger's own bindings
    // only; child bindings go through `redactChildBindings`.
    formatters: { log: redactSensitive, bindings: redactSensitive },
    hooks: {
      logMethod(args, method) {
        return method.apply(
          this,
          withholdErrorMessage(args) as Parameters<typeof method>,
        );
      },
    },
    ...(stream ? { stream } : {}),
  };
}

/**
 * Redacts the bindings of every child logger (`log.child({ ... })`, request
 * loggers included). pino skips `formatters.bindings` for children, so the
 * root logger's `child` is wrapped; descendants inherit the wrapper.
 */
export function redactChildBindings(logger: FastifyBaseLogger): void {
  const child = logger.child;
  logger.child = function (this: FastifyBaseLogger, bindings, options) {
    const safe = isRecord(bindings) ? redactSensitive(bindings) : bindings;
    return child.call(this, safe, options);
  };
}
