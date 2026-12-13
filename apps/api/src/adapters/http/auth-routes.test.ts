// The auth mount's fixed parts (story 7.1): the five routes, the forwarded
// header allowlist and the error mapping. Story 7.4: the lockout's
// `Retry-After` computation.
import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { CLIENT_IP_HEADER, type Auth } from "#api/adapters/auth/auth.js";
import { TEST_CSRF_HEADERS } from "#api/testing/test-app.js";
import { buildApp } from "./app.js";
import {
  AUTH_ROUTES,
  authProblemCode,
  authRoutes,
  FORWARDED_HEADERS,
  lockoutRetrySeconds,
} from "./auth-routes.js";
import { problemBody } from "./problem.js";

describe("the auth mount", () => {
  it("serves exactly the five endpoints", () => {
    expect(AUTH_ROUTES.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "POST /sign-in/email",
      "POST /two-factor/verify-totp",
      "POST /two-factor/verify-backup-code",
      "POST /sign-out",
      "GET /get-session",
    ]);
  });

  it("forwards no credential, address or proxy header", () => {
    const forwarded: readonly string[] = FORWARDED_HEADERS;
    for (const header of [
      "cookie",
      "authorization",
      "x-forwarded-for",
      "x-real-ip",
      "forwarded",
      "host",
      CLIENT_IP_HEADER,
    ]) {
      expect(forwarded).not.toContain(header);
    }
  });

  it.each([
    [400, "unauthenticated"],
    [401, "unauthenticated"],
    [403, "forbidden"],
    [404, "not_found"],
    [409, "conflict"],
    [429, "rate_limited"],
    [405, "internal_error"],
    [500, "internal_error"],
    [503, "internal_error"],
  ])("maps a framework %i to %s", (status, code) => {
    expect(authProblemCode(status)).toBe(code);
  });
});

describe("lockoutRetrySeconds (story 7.4)", () => {
  const now = Date.UTC(2026, 11, 13, 12, 0, 0);
  const at = (ms: number) => new Date(now + ms);

  it.each([
    ["the whole lock ahead", 900_000, 900],
    ["rounds a fraction up", 899_001, 900],
    ["one second and a bit", 1_001, 2],
    ["exactly one second", 1_000, 1],
    ["less than a second", 1, 1],
    ["just lapsed", 0, 1],
    ["lapsed a while ago", -60_000, 1],
    ["clock skew beyond the duration", 905_000, 900],
  ])("%s", (_name, ahead, seconds) => {
    expect(lockoutRetrySeconds(at(ahead), now)).toBe(seconds);
  });

  it("a missing or unreadable lock says retry now", () => {
    expect(lockoutRetrySeconds(null, now)).toBe(1);
    expect(lockoutRetrySeconds(new Date(Number.NaN), now)).toBe(1);
  });
});

describe("429 relaying (story 7.4), with a stand-in framework and no database", () => {
  const pool = new pg.Pool({ connectionString: "postgres://x@127.0.0.1:9/x" });
  const db = new Kysely<unknown>({ dialect: new PostgresDialect({ pool }) });
  afterAll(() => db.destroy());

  async function mount(response: () => Response) {
    const lines: Record<string, unknown>[] = [];
    const auth = { handler: async () => response() } as unknown as Auth;
    const app = await buildApp({
      routes: async (scope) => {
        await scope.register(
          authRoutes({
            auth,
            origin: "http://localhost",
            cookies: { session: "s", twoFactor: "t" },
            db,
          }),
          { prefix: "/api/auth" },
        );
      },
      exportCredentialDigest: Buffer.alloc(32),
      ownerAuthenticated: async () => false,
      csrfOrigin: "http://localhost",
      logStream: {
        write: (line) => void lines.push(JSON.parse(line) as never),
      },
    });
    return { app, lines };
  }

  const verifyTotp = {
    method: "POST" as const,
    url: "/api/auth/two-factor/verify-totp",
    headers: { ...TEST_CSRF_HEADERS, "content-type": "application/json" },
    payload: JSON.stringify({ code: "123456" }),
  };

  it("the rate limiter's 429 keeps its retry time and logs `throttled`", async () => {
    const { app, lines } = await mount(
      () =>
        new Response("{}", { status: 429, headers: { "x-retry-after": "7" } }),
    );
    const response = await app.inject(verifyTotp);
    expect(response.statusCode).toBe(429);
    expect(response.headers["retry-after"]).toBe("7");
    expect(response.body).toBe(problemBody("rate_limited"));
    expect(lines.filter((line) => line.event)).toMatchObject([
      {
        event: "auth.sign_in.second_factor",
        outcome: "throttled",
        method: "totp",
      },
    ]);
    await app.close();
  });

  it("a lockout whose retry time cannot be read is still refused: 429 without Retry-After, an error logged, `locked`", async () => {
    const { app, lines } = await mount(
      () => new Response("{}", { status: 429 }),
    );
    const response = await app.inject(verifyTotp);
    expect(response.statusCode).toBe(429);
    expect(response.headers["retry-after"]).toBeUndefined();
    expect(response.body).toBe(problemBody("rate_limited"));
    expect(
      lines.some(
        (line) =>
          line.level === 50 && line.msg === "lockout retry time unavailable",
      ),
    ).toBe(true);
    expect(lines.filter((line) => line.event)).toMatchObject([
      {
        event: "auth.sign_in.second_factor",
        outcome: "locked",
        method: "totp",
      },
    ]);
    await app.close();
  });
});
