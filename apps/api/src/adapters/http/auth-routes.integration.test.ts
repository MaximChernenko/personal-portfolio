// Owner sign-in over HTTP on real PostgreSQL (story 7.1; AD-14, AD-15). The
// Owner is created by the admin CLI's commands on portfolio_admin; the test
// root (real auth stack, portfolio_api) serves the five auth routes and the
// production Project routes as `owner`. Covers the I/O matrix: TOTP and
// backup-code sign-in, password only, replay and backup-code races (forced
// overlap), strict bodies, the endpoint enumeration (A3-20), raw tokens
// (A3-4), credential crossing, and database failures in the guard and hooks.
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sql, type Kysely } from "kysely";
import { createAuth } from "#api/adapters/auth/auth.js";
import {
  CREDENTIAL_LOCK_KEY,
  revokeCredentials,
} from "#api/adapters/auth/credential-marker.js";
import { createDatabase, type Database } from "#api/adapters/db/client.js";
import { migrate, MIGRATOR_ROLE } from "#api/adapters/db/migrator.js";
import {
  ADMIN_ROLE,
  API_ROLE,
  createTestDatabase,
  migrationsWith,
  query,
  removeDir,
  type TestDatabase,
} from "#api/adapters/db/test-harness.js";
import { createOwner } from "#api/cli/owner-admin.js";
import {
  adminHandle,
  AUTH,
  CHALLENGE_COOKIE,
  cookieFrom,
  enrolmentCode,
  OWNER_EMAIL,
  OWNER_PASSWORD,
  ownerSession,
  printedBackupCodes,
  printedUri,
  sameOrigin,
  ScriptedIo,
  SESSION_COOKIE,
  setCookies,
  signIn,
  verify,
  type AdminHandle,
} from "#api/testing/owner-fixture.js";
import {
  buildTestApp,
  TEST_AUTH_ORIGIN,
  TEST_AUTH_SECRET,
  TEST_CSRF_HEADERS,
  TEST_EXPORT_CREDENTIAL,
} from "#api/testing/test-app.js";
import { codeFromUri, secretFromUri } from "#api/testing/totp.js";
import { AUTH_ROUTES } from "./auth-routes.js";
import { problemBody } from "./problem.js";

const OWNER_ROUTE = "/api/projects";
/** The CMS's CSRF headers (story 7.4), for requests without a JSON body. */
const CSRF_PASS = TEST_CSRF_HEADERS;
const PAIRS = 5;

let db: TestDatabase;
let dir: string;
let database: Database;
let app: FastifyInstance;
let admin: AdminHandle;
let uri: string;
let backupCodes: string[];
const lines: string[] = [];

beforeAll(async () => {
  db = await createTestDatabase();
  dir = await migrationsWith();
  await migrate({
    connection: db.as(MIGRATOR_ROLE),
    migrationsDir: dir,
    lockTimeout: "5s",
    statementTimeout: "30s",
  });
  database = createDatabase(db.url(API_ROLE));
  app = await buildTestApp({
    database,
    lookups: { count: 0 },
    logStream: { write: (line) => void lines.push(line) },
  });
  admin = adminHandle(db.url(ADMIN_ROLE));
  const io = new ScriptedIo([OWNER_PASSWORD, OWNER_PASSWORD], [enrolmentCode]);
  await createOwner(admin.deps(io), { email: OWNER_EMAIL, name: "Owner" });
  uri = printedUri(io.output);
  backupCodes = printedBackupCodes(io.output);
});

afterAll(async () => {
  await app?.close();
  await database?.destroy();
  await admin?.destroy();
  await db?.drop();
  if (dir) await removeDir(dir);
});

/** Claims and sessions are reset between tests, so each may use any code. */
beforeEach(async () => {
  await query(
    db.admin(),
    `DELETE FROM totp_claim; DELETE FROM "session"; DELETE FROM verification;
     UPDATE "twoFactor" SET "failedVerificationCount" = 0, "lockedUntil" = NULL`,
  );
});

async function count(table: string): Promise<number> {
  const { rows } = await query<{ n: number }>(
    db.admin(),
    `SELECT count(*)::int AS n FROM ${table}`,
  );
  return rows[0].n;
}

async function ownerRoute(cookie?: string): Promise<LightMyRequestResponse> {
  return app.inject({
    url: OWNER_ROUTE,
    headers: cookie === undefined ? {} : { cookie },
  });
}

/** Holds `lock` on `table` until `waiters` API sessions wait on it, then runs `race` to completion. */
async function forcedOverlap<T>(
  table: string,
  lock: string,
  waiters: number,
  race: () => Promise<T>,
): Promise<T> {
  const holder = new pg.Client(db.admin());
  await holder.connect();
  try {
    await holder.query("BEGIN");
    await holder.query(`LOCK TABLE ${table} IN ${lock} MODE`);
    const running = race();
    // Polled on fresh connections: inside the holder's transaction the
    // statistics views would stay a snapshot.
    const deadline = Date.now() + 10_000;
    for (;;) {
      const { rows } = await query<{ n: number }>(
        db.admin(),
        `SELECT count(*)::int AS n FROM pg_stat_activity
          WHERE datname = current_database() AND usename = $1
            AND wait_event_type = 'Lock'`,
        [API_ROLE],
      );
      if (rows[0].n >= waiters) break;
      if (Date.now() > deadline) {
        throw new Error(`only ${rows[0].n} of ${waiters} requests waited`);
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    await holder.query("COMMIT");
    return await running;
  } finally {
    await holder.end();
  }
}

describe("sign-in (I/O matrix)", () => {
  it("password + TOTP: a stamped session (totp) that reaches an owner route", async () => {
    const { response, challenge } = await signIn(app);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ twoFactorRequired: true });
    expect(challenge).toBeDefined();
    expect(cookieFrom(response, SESSION_COOKIE)).toBeUndefined();

    const verified = await verify(app, "totp", challenge, codeFromUri(uri));
    expect(verified.statusCode).toBe(200);
    expect(verified.json()).toEqual({ signedIn: true });
    expect(verified.headers["cache-control"]).toBe("no-store");
    const session = cookieFrom(verified, SESSION_COOKIE);
    expect(session).toBeDefined();
    const cookieLine = setCookies(verified).find((line) =>
      line.startsWith(`${SESSION_COOKIE}=`),
    );
    expect(cookieLine).toMatch(/HttpOnly/i);
    expect(cookieLine).toMatch(/SameSite=Lax/i);

    const { rows } = await query<{ method: string; lifetime: number }>(
      db.admin(),
      `SELECT m.method,
              extract(epoch FROM s."expiresAt" - s."createdAt")::int AS lifetime
         FROM session_mfa m JOIN "session" s ON s.id = m.session_id`,
    );
    expect(rows).toEqual([{ method: "totp", lifetime: 12 * 60 * 60 }]);
    expect((await ownerRoute(session)).statusCode).toBe(200);
  });

  it("password + backup code: an ordinary stamped session (backup_code); the code is consumed", async () => {
    const code = backupCodes[0];
    const first = await signIn(app);
    const verified = await verify(app, "backup-code", first.challenge, code);
    expect(verified.statusCode).toBe(200);
    expect(verified.json()).toEqual({ signedIn: true });
    const session = cookieFrom(verified, SESSION_COOKIE);
    expect((await ownerRoute(session)).statusCode).toBe(200);
    const { rows } = await query(db.admin(), "SELECT method FROM session_mfa");
    expect(rows).toEqual([{ method: "backup_code" }]);

    const again = await signIn(app);
    const reused = await verify(app, "backup-code", again.challenge, code);
    expect(reused.statusCode).toBe(401);
    expect(reused.body).toBe(problemBody("unauthenticated"));
    expect(cookieFrom(reused, SESSION_COOKIE)).toBeUndefined();
    expect(await count("session_mfa")).toBe(1);
  });

  it("password only: a challenge cookie, no session; owner routes stay 401", async () => {
    const { response, challenge } = await signIn(app);
    expect(response.statusCode).toBe(200);
    expect(await count(`"session"`)).toBe(0);
    expect((await ownerRoute(challenge)).statusCode).toBe(401);
  });

  it("a wrong password or an unknown email: 401, no challenge", async () => {
    const wrong = await signIn(app, "not the password");
    expect(wrong.response.statusCode).toBe(401);
    expect(wrong.response.body).toBe(problemBody("unauthenticated"));
    expect(wrong.challenge).toBeUndefined();
    const unknown = await app.inject({
      method: "POST",
      url: `${AUTH}/sign-in/email`,
      headers: sameOrigin(),
      payload: JSON.stringify({ email: "x@example.org", password: "x" }),
    });
    expect(unknown.statusCode).toBe(401);
  });

  it("a wrong TOTP code: 401, no session", async () => {
    const { challenge } = await signIn(app);
    const code = codeFromUri(uri);
    const wrong = String((Number(code) + 1) % 1_000_000).padStart(6, "0");
    const response = await verify(app, "totp", challenge, wrong);
    expect(response.statusCode).toBe(401);
    expect(await count(`"session"`)).toBe(0);
  });

  it("sign-out revokes the session and its stamp; the cookie is dead afterwards", async () => {
    const session = await ownerSession(app, uri);
    const out = await app.inject({
      method: "POST",
      url: `${AUTH}/sign-out`,
      headers: { ...CSRF_PASS, cookie: session },
    });
    expect(out.statusCode).toBe(200);
    expect(out.json()).toEqual({ signedOut: true });
    expect(await count(`"session"`)).toBe(0);
    expect(await count("session_mfa")).toBe(0);
    expect((await ownerRoute(session)).statusCode).toBe(401);
  });

  it("get-session: a fixed projection, or null", async () => {
    const session = await ownerSession(app, uri);
    const found = await app.inject({
      url: `${AUTH}/get-session`,
      headers: { cookie: session },
    });
    expect(found.statusCode).toBe(200);
    expect(found.headers["cache-control"]).toBe("no-store");
    const body = found.json() as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(["session", "user"]);
    expect(body).toEqual({
      session: { expiresAt: expect.stringMatching(/Z$/) as string },
      user: { name: "Owner", email: OWNER_EMAIL },
    });
    const none = await app.inject({ url: `${AUTH}/get-session` });
    expect(none.statusCode).toBe(200);
    expect(none.body).toBe("null");
  });
});

describe("strict bodies (I/O matrix)", () => {
  it.each([
    ["verify-totp", { trustDevice: true }],
    ["verify-totp", { trustDevice: false }],
    ["verify-totp", { extra: 1 }],
    ["verify-backup-code", { trustDevice: true }],
    ["verify-backup-code", { disableSession: true }],
  ])(
    "%s with %j: 422 before the framework, no session, no trust cookie",
    async (path, extra) => {
      const { challenge } = await signIn(app);
      const code = path === "verify-totp" ? codeFromUri(uri) : backupCodes[1];
      const response = await app.inject({
        method: "POST",
        url: `${AUTH}/two-factor/${path}`,
        headers: sameOrigin(challenge),
        payload: JSON.stringify({ code, ...extra }),
      });
      expect(response.statusCode).toBe(422);
      expect(response.json()).toMatchObject({ code: "validation_failed" });
      expect(setCookies(response)).toEqual([]);
      expect(await count(`"session"`)).toBe(0);
      expect(await count("totp_claim")).toBe(0);
    },
  );

  it.each([
    { rememberMe: false },
    { callbackURL: "https://evil.example" },
    { extra: 1 },
  ])("sign-in with %j: 422, no challenge", async (extra) => {
    const response = await app.inject({
      method: "POST",
      url: `${AUTH}/sign-in/email`,
      headers: sameOrigin(),
      payload: JSON.stringify({
        email: OWNER_EMAIL,
        password: OWNER_PASSWORD,
        ...extra,
      }),
    });
    expect(response.statusCode).toBe(422);
    expect(await count("verification")).toBe(0);
  });

  it("a form body is refused (415) and malformed codes are 422", async () => {
    const form = await app.inject({
      method: "POST",
      url: `${AUTH}/sign-in/email`,
      headers: { ...CSRF_PASS, "content-type": "text/plain" },
      payload: `email=${OWNER_EMAIL}`,
    });
    expect(form.statusCode).toBe(415);
    const { challenge } = await signIn(app);
    for (const code of ["12345", "1234567", "abcdef", 123456]) {
      const response = await app.inject({
        method: "POST",
        url: `${AUTH}/two-factor/verify-totp`,
        headers: sameOrigin(challenge),
        payload: JSON.stringify({ code }),
      });
      expect(response.statusCode, String(code)).toBe(422);
    }
  });
});

describe("TOTP replay (I/O matrix; A3-21)", () => {
  it("the same code on two challenges, sequentially: exactly one success", async () => {
    const code = codeFromUri(uri);
    const a = await signIn(app);
    const b = await signIn(app);
    expect((await verify(app, "totp", a.challenge, code)).statusCode).toBe(200);
    const loser = await verify(app, "totp", b.challenge, code);
    expect(loser.statusCode).toBe(401);
    expect(cookieFrom(loser, SESSION_COOKIE)).toBeUndefined();
    expect(await count("session_mfa")).toBe(1);
    expect(await count(`"session"`)).toBe(1);
  });

  it(`the same code on two challenges, forced overlap at the claim: exactly one success in ${PAIRS} pairs`, async () => {
    for (let pair = 0; pair < PAIRS; pair++) {
      await query(db.admin(), `DELETE FROM totp_claim; DELETE FROM "session"`);
      const code = codeFromUri(uri);
      const a = await signIn(app);
      const b = await signIn(app);
      // Both claim INSERTs wait behind the lock, then run together.
      const results = await forcedOverlap("totp_claim", "SHARE", 2, () =>
        Promise.all([
          verify(app, "totp", a.challenge, code),
          verify(app, "totp", b.challenge, code),
        ]),
      );
      const statuses = results.map((result) => result.statusCode).sort();
      expect(statuses, `pair ${pair}`).toEqual([200, 401]);
      expect(await count("session_mfa"), `pair ${pair}`).toBe(1);
      expect(await count(`"session"`), `pair ${pair}`).toBe(1);
      expect(await count("totp_claim"), `pair ${pair}`).toBe(1);
    }
  });

  it("the CLI's enrolment code was claimed: it cannot sign in", async () => {
    // beforeEach cleared the claims, so claim it again the way the CLI did.
    const code = codeFromUri(uri, 1);
    const a = await signIn(app);
    expect((await verify(app, "totp", a.challenge, code)).statusCode).toBe(200);
    const b = await signIn(app);
    expect((await verify(app, "totp", b.challenge, code)).statusCode).toBe(401);
  });

  it("a claim stores no raw code: only a 32-byte keyed digest", async () => {
    const code = codeFromUri(uri);
    const { challenge } = await signIn(app);
    await verify(app, "totp", challenge, code);
    const { rows } = await query<{ mac: Buffer }>(
      db.admin(),
      "SELECT code_mac AS mac FROM totp_claim",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].mac).toHaveLength(32);
    expect(rows[0].mac.toString("latin1")).not.toContain(code);
    expect(rows[0].mac.toString("hex")).not.toContain(code);
  });
});

describe("backup-code race (I/O matrix; A3-22)", () => {
  it(`one code on two challenges, forced overlap at the compare-and-swap: one success, the loser 409, in ${PAIRS} pairs`, async () => {
    for (let pair = 0; pair < PAIRS; pair++) {
      await query(db.admin(), `DELETE FROM "session"`);
      const code = backupCodes[2 + pair];
      const a = await signIn(app);
      const b = await signIn(app);
      // Both read the stored codes, then wait to write them back.
      const results = await forcedOverlap(`"twoFactor"`, "SHARE", 2, () =>
        Promise.all([
          verify(app, "backup-code", a.challenge, code),
          verify(app, "backup-code", b.challenge, code),
        ]),
      );
      const statuses = results.map((result) => result.statusCode).sort();
      expect(statuses, `pair ${pair}`).toEqual([200, 409]);
      const loser = results.find((result) => result.statusCode === 409);
      expect(loser?.body).toBe(problemBody("conflict"));
      expect(await count("session_mfa"), `pair ${pair}`).toBe(1);
    }
  });
});

/** The routed endpoints of a Better Auth instance, as its router builds them. */
function frameworkEndpoints(api: Record<string, unknown>): string[] {
  const out = new Set<string>();
  for (const value of Object.values(api)) {
    const endpoint = value as {
      path?: string;
      options?: {
        method?: string | string[];
        metadata?: { SERVER_ONLY?: boolean };
      };
    };
    if (!endpoint?.path || !endpoint.options) continue;
    if (endpoint.options.metadata?.SERVER_ONLY) continue;
    out.add(endpoint.path);
  }
  return [...out].sort();
}

const METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];

describe("endpoint enumeration (A3-20)", () => {
  it("of every routed Better Auth endpoint and method, only the five routes are reachable; no response leaks a secret", async () => {
    const auth = createAuth({
      db: database.db as never,
      secret: TEST_AUTH_SECRET,
      origin: TEST_AUTH_ORIGIN,
      rateLimit: false,
    });
    const paths = frameworkEndpoints(auth.api as Record<string, unknown>);
    // The framework routes far more than five endpoints, among them the ones
    // that read or replace a factor.
    expect(paths).toEqual(
      expect.arrayContaining([
        "/two-factor/get-totp-uri",
        "/two-factor/enable",
        "/two-factor/disable",
        "/two-factor/generate-backup-codes",
        "/update-session",
        "/change-password",
        "/list-sessions",
        "/sign-up/email",
      ]),
    );
    const allowed = new Set(
      AUTH_ROUTES.map((route) => `${route.method} ${route.path}`),
    );

    // Requests carry a stamped session and a live challenge.
    const session = await ownerSession(app, uri);
    const { challenge } = await signIn(app);
    const cookie = [session, challenge].join("; ");
    const { rows } = await query<{ token: string; id: string; userId: string }>(
      db.admin(),
      `SELECT token, id, "userId" FROM "session"`,
    );
    const secrets = [
      ...rows.flatMap((row) => [row.token, row.id, row.userId]),
      secretFromUri(uri).toString("latin1"),
      new URL(uri).searchParams.get("secret") as string,
      "otpauth",
      ...backupCodes,
    ];

    const reached: string[] = [];
    const bodies: string[] = [];
    for (const path of paths) {
      for (const method of METHODS) {
        const url = `${AUTH}${path.replace(/:[A-Za-z]+/g, "x")}`;
        const response = await app.inject({
          method: method as "GET",
          url,
          headers: { ...sameOrigin(cookie) },
          payload:
            method === "GET" || method === "HEAD"
              ? undefined
              : JSON.stringify({ password: OWNER_PASSWORD }),
        });
        bodies.push(response.body, JSON.stringify(response.headers));
        if (response.statusCode !== 404) reached.push(`${method} ${path}`);
        else if (method !== "HEAD") {
          expect(response.body).toBe(problemBody("not_found"));
        }
      }
    }
    // Exactly the five routes answer anything but 404.
    expect(reached.sort()).toEqual([...allowed].sort());
    for (const body of bodies) {
      for (const secret of secrets) expect(body).not.toContain(secret);
    }
    // Nothing created, replaced or removed a factor.
    expect(await count(`"twoFactor"`)).toBe(1);
  });

  it.each([
    ["GET", "/two-factor/get-totp-uri"],
    ["POST", "/two-factor/get-totp-uri"],
    ["POST", "/two-factor/enable"],
    ["POST", "/two-factor/disable"],
    ["POST", "/two-factor/generate-backup-codes"],
    ["POST", "/Sign-In/email"],
    ["POST", "/sign-in/email/"],
    ["POST", "//sign-in/email"],
    ["POST", "/sign-in%2Femail"],
    ["HEAD", "/get-session"],
    ["OPTIONS", "/sign-in/email"],
    ["GET", "/sign-in/email"],
    ["POST", "/get-session"],
    ["GET", ""],
    ["GET", "/"],
  ])("%s /api/auth%s: 404, nothing forwarded", async (method, path) => {
    const response = await app.inject({
      method: method as "GET",
      url: `${AUTH}${path}`,
      headers: sameOrigin(),
      payload:
        method === "POST"
          ? JSON.stringify({ email: OWNER_EMAIL, password: OWNER_PASSWORD })
          : undefined,
    });
    expect(response.statusCode).toBe(404);
    expect(await count("verification")).toBe(0);
  });
});

describe("percent-encoding", () => {
  it("an encoded unreserved character decodes to the same route, which forwards its own fixed URL", async () => {
    // find-my-way decodes %65 to "e": the request is the sign-in route itself.
    const response = await app.inject({
      method: "POST",
      url: `${AUTH}/sign-in/%65mail`,
      headers: sameOrigin(),
      payload: JSON.stringify({ email: OWNER_EMAIL, password: OWNER_PASSWORD }),
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ twoFactorRequired: true });
  });
});

describe("credentials that must not authenticate (A3-4; AD-15)", () => {
  it("the raw stored token, in any form, is not a session", async () => {
    const session = await ownerSession(app, uri);
    const { rows } = await query<{ token: string }>(
      db.admin(),
      `SELECT token FROM "session"`,
    );
    const raw = rows[0].token;
    const signature = decodeURIComponent(session.split("=")[1]).split(".")[1];
    const forms = [
      { headers: { cookie: `${SESSION_COOKIE}=${raw}` } },
      { headers: { cookie: `${SESSION_COOKIE}=${raw}.` } },
      { headers: { cookie: `${SESSION_COOKIE}=${raw}.${"A".repeat(43)}=` } },
      { headers: { cookie: `__Secure-${SESSION_COOKIE}=${raw}` } },
      { headers: { cookie: `__Secure-${session}` } },
      { headers: { authorization: `Bearer ${raw}` } },
      { headers: { authorization: `Bearer ${raw}.${signature}` } },
      { query: { token: raw } },
      // The valid cookie twice is ambiguous and refused.
      { headers: { cookie: `${session}; ${session}` } },
    ];
    for (const form of forms) {
      const owner = await app.inject({ url: OWNER_ROUTE, ...form });
      expect(owner.statusCode, JSON.stringify(form)).toBe(401);
      const found = await app.inject({ url: `${AUTH}/get-session`, ...form });
      expect(found.body, JSON.stringify(form)).toBe("null");
    }
    // In a JSON body, on an owner route.
    const inBody = await app.inject({
      method: "POST",
      url: OWNER_ROUTE,
      headers: sameOrigin(),
      payload: JSON.stringify({ token: raw }),
    });
    expect(inBody.statusCode).toBe(401);
    // Control: the signed cookie does authenticate.
    expect((await ownerRoute(session)).statusCode).toBe(200);
  });

  it("the export credential opens no owner route; an Owner session opens no export", async () => {
    const session = await ownerSession(app, uri);
    const owner = await app.inject({
      url: OWNER_ROUTE,
      headers: { authorization: `Bearer ${TEST_EXPORT_CREDENTIAL}` },
    });
    expect(owner.statusCode).toBe(401);
    const exported = await app.inject({
      url: "/api/export",
      headers: { cookie: session },
    });
    expect(exported.statusCode).toBe(401);
  });

  it("a session without a stamp is not an owner session", async () => {
    const session = await ownerSession(app, uri);
    await query(db.admin(), "DELETE FROM session_mfa");
    expect((await ownerRoute(session)).statusCode).toBe(401);
  });

  it("an account without a verified factor cannot sign in: no session leaves the API", async () => {
    await query(db.admin(), `UPDATE "user" SET "twoFactorEnabled" = false`);
    try {
      const { response } = await signIn(app);
      expect(response.statusCode).toBe(401);
      expect(setCookies(response)).toEqual([]);
      expect(await count(`"session"`)).toBe(0);
    } finally {
      await query(db.admin(), `UPDATE "user" SET "twoFactorEnabled" = true`);
    }
  });

  it("a foreign Origin is refused on the verifications by the CSRF guard (story 7.4)", async () => {
    const { challenge } = await signIn(app);
    const response = await app.inject({
      method: "POST",
      url: `${AUTH}/two-factor/verify-totp`,
      headers: {
        ...sameOrigin(challenge),
        origin: "https://evil.example",
      },
      payload: JSON.stringify({ code: codeFromUri(uri) }),
    });
    expect(response.statusCode).toBe(403);
    expect(await count(`"session"`)).toBe(0);
  });

  it("behind the guard, Better Auth's own origin check still refuses a foreign Origin (second layer)", async () => {
    const session = await ownerSession(app, uri);
    const auth = createAuth({
      db: database.db as never,
      secret: TEST_AUTH_SECRET,
      origin: TEST_AUTH_ORIGIN,
      rateLimit: false,
    });
    // Straight to the framework, bypassing the route guard.
    const response = await auth.handler(
      new Request(`${TEST_AUTH_ORIGIN}${AUTH}/sign-out`, {
        method: "POST",
        headers: {
          origin: "https://evil.example",
          cookie: session,
          "content-type": "application/json",
        },
        body: "{}",
      }),
    );
    expect(response.status).toBe(403);
    expect(await count(`"session"`)).toBe(1);
  });
});

describe("a revocation during a sign-in (credential marker)", () => {
  async function ownerId(): Promise<string> {
    const { rows } = await query<{ id: string }>(
      db.admin(),
      `SELECT id FROM "user"`,
    );
    return rows[0].id;
  }

  /** Waits until `count` API sessions wait on an advisory lock. */
  async function parked(count: number): Promise<void> {
    const deadline = Date.now() + 10_000;
    for (;;) {
      const { rows } = await query<{ n: number }>(
        db.admin(),
        `SELECT count(*)::int AS n FROM pg_stat_activity
          WHERE datname = current_database() AND usename = $1
            AND wait_event_type = 'Lock' AND wait_event = 'advisory'`,
        [API_ROLE],
      );
      if (rows[0].n >= count) return;
      if (Date.now() > deadline) throw new Error("nothing parked");
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  /**
   * Holds the exclusive lock while `start` runs and parks, then revokes the
   * way the CLI does (marker, challenges, sessions) and commits.
   */
  async function revokeWhileParked<T>(start: () => Promise<T>): Promise<T> {
    const userId = await ownerId();
    let pending: Promise<T> | undefined;
    await (admin.database.db as Kysely<unknown>)
      .transaction()
      .execute(async (trx) => {
        await sql`SELECT pg_advisory_xact_lock(${CREDENTIAL_LOCK_KEY})`.execute(
          trx,
        );
        pending = start();
        await parked(1);
        await revokeCredentials(trx, userId);
      });
    return pending as Promise<T>;
  }

  it("a sign-in parked at its post-check: 401, no cookie, no challenge left", async () => {
    const { response } = await revokeWhileParked(() => signIn(app));
    expect(response.statusCode).toBe(401);
    expect(response.body).toBe(problemBody("unauthenticated"));
    expect(setCookies(response)).toEqual([]);
    expect(await count("verification")).toBe(0);
    expect(await count(`"session"`)).toBe(0);
  });

  it("a verification parked at its after-hook check: 401, no session, no stamp", async () => {
    const { challenge } = await signIn(app);
    const response = await revokeWhileParked(() =>
      verify(app, "totp", challenge, codeFromUri(uri)),
    );
    expect(response.statusCode).toBe(401);
    expect(cookieFrom(response, SESSION_COOKIE)).toBeUndefined();
    expect(await count(`"session"`)).toBe(0);
    expect(await count("session_mfa")).toBe(0);
  });

  it("a backup-code verification parked at its after-hook check: 401, no session, no stamp", async () => {
    const { challenge } = await signIn(app);
    const response = await revokeWhileParked(() =>
      verify(app, "backup-code", challenge, backupCodes[7]),
    );
    expect(response.statusCode).toBe(401);
    expect(await count(`"session"`)).toBe(0);
    expect(await count("session_mfa")).toBe(0);
  });
});

describe("database failures fail closed (I/O matrix)", () => {
  async function withRevoked(
    statement: string,
    restore: string,
    body: () => Promise<void>,
  ): Promise<void> {
    await query(db.admin(), statement);
    try {
      await body();
    } finally {
      await query(db.admin(), restore);
    }
  }

  it("the owner check cannot read the stamp: 500, the route never runs", async () => {
    const session = await ownerSession(app, uri);
    await withRevoked(
      `REVOKE SELECT ON session_mfa FROM ${API_ROLE}`,
      `GRANT SELECT ON session_mfa TO ${API_ROLE}`,
      async () => {
        const response = await ownerRoute(session);
        expect(response.statusCode).toBe(500);
        expect(response.body).toBe(problemBody("internal_error"));
      },
    );
  });

  it("the after-hook cannot write the stamp: 500, no session, no stamp", async () => {
    const { challenge } = await signIn(app);
    await withRevoked(
      `REVOKE INSERT ON session_mfa FROM ${API_ROLE}`,
      `GRANT INSERT ON session_mfa TO ${API_ROLE}`,
      async () => {
        const response = await verify(app, "totp", challenge, codeFromUri(uri));
        expect(response.statusCode).toBe(500);
        expect(cookieFrom(response, SESSION_COOKIE)).toBeUndefined();
      },
    );
    expect(await count(`"session"`)).toBe(0);
    expect(await count("session_mfa")).toBe(0);
  });

  it("the before-hook cannot claim: 500, no session", async () => {
    const { challenge } = await signIn(app);
    await withRevoked(
      `REVOKE INSERT ON totp_claim FROM ${API_ROLE}`,
      `GRANT INSERT (user_id, two_factor_id, code_mac) ON totp_claim TO ${API_ROLE}`,
      async () => {
        const response = await verify(app, "totp", challenge, codeFromUri(uri));
        expect(response.statusCode).toBe(500);
      },
    );
    expect(await count(`"session"`)).toBe(0);
    expect(await count("session_mfa")).toBe(0);
  });
});

describe("logging", () => {
  it("no log line carries a code, a password, a cookie or a token", async () => {
    const session = await ownerSession(app, uri);
    const joined = lines.join("\n");
    expect(joined).not.toContain(OWNER_PASSWORD);
    expect(joined).not.toContain(decodeURIComponent(session.split("=")[1]));
    for (const code of backupCodes) expect(joined).not.toContain(code);
    expect(joined).not.toContain(CHALLENGE_COOKIE);
  });
});
