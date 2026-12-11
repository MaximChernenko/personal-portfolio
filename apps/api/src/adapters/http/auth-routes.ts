// The Owner sign-in HTTP surface (story 7.1; AD-14, AD-15): five explicit
// `public` routes, and nothing else under `/api/auth`. Any other path, method
// or spelling stays unmatched and the route guard answers 404 before anything
// reaches Better Auth (policies.ts).
//
//   POST /api/auth/sign-in/email              body: email, password
//   POST /api/auth/two-factor/verify-totp     body: code (6 digits)
//   POST /api/auth/two-factor/verify-backup-code  body: code
//   POST /api/auth/sign-out
//   GET  /api/auth/get-session                (no HEAD twin)
//
// Each route validates its body against a strict contracts schema (an unknown
// member such as `trustDevice` is a 422 before the framework), then forwards a
// request it builds itself to `auth.handler`: a fixed URL, the re-serialized
// body, and only these headers: `Origin` and the `Sec-Fetch-*` trio (the
// framework's origin check), `User-Agent`, the cookies the route needs (the
// challenge cookie for the two verifications, the session cookie for sign-out
// and get-session, none for sign-in), and the client IP header set from
// Fastify's `request.ip`. With no session cookie on a verification the
// framework's re-verification branch is unreachable, and `trust_device` never
// reaches it.
//
// Responses: a success body is replaced by a fixed projection (contracts
// auth.ts); only the session and challenge cookies' `Set-Cookie` lines pass,
// and only on success. Errors become problem documents by status. Every
// response is `no-store`. A sign-in that yields a session (an account with no
// verified factor: an aborted enrolment) is refused and its session deleted,
// so no session without a second factor ever leaves the API.
import {
  backupCodeVerifyRequestSchema,
  signInRequestSchema,
  totpVerifyRequestSchema,
  type ProblemCode,
  type SessionResponse,
} from "@portfolio/contracts";
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import type { Kysely } from "kysely";
import {
  AUTH_BASE_PATH,
  CLIENT_IP_HEADER,
  type Auth,
  type AuthCookieNames,
} from "#api/adapters/auth/auth.js";
import {
  readMarker,
  sameMarker,
} from "#api/adapters/auth/credential-marker.js";
import {
  allowedCookieHeader,
  setCookieName,
} from "#api/adapters/auth/cookies.js";
import {
  sendProblem,
  sendValidationProblem,
  type ValidationIssue,
} from "./problem.js";
import { jsonBodiesOnly } from "./projects.js";

/** The five routes, relative to `/api/auth`. */
export const AUTH_ROUTES = [
  { method: "POST", path: "/sign-in/email" },
  { method: "POST", path: "/two-factor/verify-totp" },
  { method: "POST", path: "/two-factor/verify-backup-code" },
  { method: "POST", path: "/sign-out" },
  { method: "GET", path: "/get-session" },
] as const;

/** Request headers forwarded to the framework, besides cookies and the IP. */
export const FORWARDED_HEADERS = [
  "origin",
  "sec-fetch-site",
  "sec-fetch-mode",
  "sec-fetch-dest",
  "user-agent",
] as const;

/** Body limit of the auth routes, in bytes. */
export const AUTH_BODY_LIMIT = 4096;

export interface AuthRouteDeps {
  readonly auth: Auth;
  /** AUTH_ORIGIN: the forwarded URL's origin, fixed at startup. */
  readonly origin: string;
  readonly cookies: AuthCookieNames;
  /** The API's database, for the credential marker (credential-marker.ts). */
  readonly db: Kysely<unknown>;
}

/** The problem code an error status of the framework maps to. */
export function authProblemCode(status: number): ProblemCode {
  switch (status) {
    case 400:
    case 401:
      return "unauthenticated";
    case 403:
      return "forbidden";
    case 404:
      return "not_found";
    case 409:
      return "conflict";
    case 429:
      return "rate_limited";
    default:
      return "internal_error";
  }
}

const RETRY_SECONDS = /^[0-9]{1,6}$/;

/** What the routes need of a contracts (Zod) schema. */
interface BodySchema<T> {
  safeParse(
    value: unknown,
  ):
    | { success: true; data: T }
    | { success: false; error: { issues: readonly ValidationIssue[] } };
}

interface Forwarded {
  readonly response: Response;
  readonly body: unknown;
}

export function authRoutes({
  auth,
  origin,
  cookies,
  db,
}: AuthRouteDeps): FastifyPluginAsync {
  const sessionOnly = [cookies.session];
  const challengeOnly = [cookies.twoFactor];
  const passedCookies = [cookies.session, cookies.twoFactor];

  async function forward(
    request: FastifyRequest,
    method: "GET" | "POST",
    path: string,
    allowedCookies: readonly string[],
    body?: unknown,
  ): Promise<Forwarded> {
    const headers = new Headers();
    for (const name of FORWARDED_HEADERS) {
      const value = request.headers[name];
      if (typeof value === "string") headers.set(name, value);
    }
    const cookie = allowedCookieHeader(request.headers.cookie, allowedCookies);
    if (cookie !== undefined) headers.set("cookie", cookie);
    headers.set(CLIENT_IP_HEADER, request.ip);
    if (body !== undefined) headers.set("content-type", "application/json");
    const response = await auth.handler(
      new Request(`${origin}${AUTH_BASE_PATH}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    let parsed: unknown;
    if (response.ok) {
      const text = await response.text();
      parsed = text === "" ? null : (JSON.parse(text) as unknown);
    } else {
      await response.body?.cancel();
    }
    return { response, body: parsed };
  }

  function relayError(
    request: FastifyRequest,
    reply: FastifyReply,
    response: Response,
  ): FastifyReply {
    const code = authProblemCode(response.status);
    if (code === "internal_error") {
      request.log.error(
        { authStatus: response.status },
        "auth endpoint failed",
      );
    }
    if (code === "rate_limited") {
      const retry = response.headers.get("x-retry-after");
      if (retry !== null && RETRY_SECONDS.test(retry)) {
        reply.header("retry-after", retry);
      }
    }
    return sendProblem(reply, code);
  }

  function relayCookies(reply: FastifyReply, response: Response): void {
    const lines = response.headers
      .getSetCookie()
      .filter((line) => passedCookies.includes(setCookieName(line)));
    if (lines.length > 0) reply.header("set-cookie", lines);
  }

  function parsedBody<T>(
    schema: BodySchema<T>,
    request: FastifyRequest,
    reply: FastifyReply,
  ): T | undefined {
    const parsed = schema.safeParse(request.body);
    if (parsed.success) return parsed.data;
    sendValidationProblem(reply, parsed.error.issues);
    return undefined;
  }

  return async (app) => {
    jsonBodiesOnly(app);
    // Scoped to these routes: every response they give, whichever path
    // produced it.
    app.addHook("onSend", async (_request, reply, payload) => {
      reply.header("cache-control", "no-store");
      return payload;
    });

    app.post(
      "/sign-in/email",
      { config: { policy: "public" }, bodyLimit: AUTH_BODY_LIMIT },
      async (request, reply) => {
        const body = parsedBody(signInRequestSchema, request, reply);
        if (body === undefined) return reply;
        // The credentials this sign-in starts under; checked again below.
        const before = await readMarker(db);
        const { response, body: result } = await forward(
          request,
          "POST",
          "/sign-in/email",
          [],
          body,
        );
        if (!response.ok) return relayError(request, reply, response);
        const outcome = result as {
          twoFactorRedirect?: unknown;
          token?: unknown;
        };
        if (outcome?.twoFactorRedirect !== true) {
          // A session without a second factor: delete it, hand out nothing.
          if (typeof outcome?.token === "string") {
            const context = await auth.$context;
            await context.internalAdapter.deleteSession(outcome.token);
          }
          return sendProblem(reply, "unauthenticated");
        }
        // A revocation since the password check (a password change, say)
        // makes the challenge worthless: it is not handed out, and the
        // revocation deletes it (credential-marker.ts).
        const after = await readMarker(db, { wait: true });
        if (!sameMarker(before, after)) {
          return sendProblem(reply, "unauthenticated");
        }
        relayCookies(reply, response);
        return reply.send({ twoFactorRequired: true });
      },
    );

    const verify = (path: string, schema: BodySchema<{ code: string }>) =>
      app.post(
        path,
        { config: { policy: "public" }, bodyLimit: AUTH_BODY_LIMIT },
        async (request, reply) => {
          const body = parsedBody(schema, request, reply);
          if (body === undefined) return reply;
          const { response } = await forward(
            request,
            "POST",
            path,
            challengeOnly,
            body,
          );
          if (!response.ok) return relayError(request, reply, response);
          relayCookies(reply, response);
          return reply.send({ signedIn: true });
        },
      );
    verify("/two-factor/verify-totp", totpVerifyRequestSchema);
    verify("/two-factor/verify-backup-code", backupCodeVerifyRequestSchema);

    app.post(
      "/sign-out",
      { config: { policy: "public" }, bodyLimit: AUTH_BODY_LIMIT },
      async (request, reply) => {
        const { response } = await forward(
          request,
          "POST",
          "/sign-out",
          sessionOnly,
        );
        if (!response.ok) return relayError(request, reply, response);
        relayCookies(reply, response);
        return reply.send({ signedOut: true });
      },
    );

    app.get(
      "/get-session",
      { config: { policy: "public" }, exposeHeadRoute: false },
      async (request, reply) => {
        const { response, body } = await forward(
          request,
          "GET",
          "/get-session",
          sessionOnly,
        );
        if (!response.ok) return relayError(request, reply, response);
        relayCookies(reply, response);
        const found = body as {
          session?: { expiresAt?: unknown };
          user?: { name?: unknown; email?: unknown };
        } | null;
        const projection: SessionResponse =
          found?.session && found.user
            ? {
                session: {
                  expiresAt: new Date(
                    found.session.expiresAt as string,
                  ).toISOString(),
                },
                user: {
                  name: String(found.user.name),
                  email: String(found.user.email),
                },
              }
            : null;
        return reply
          .type("application/json; charset=utf-8")
          .send(JSON.stringify(projection));
      },
    );
  };
}
