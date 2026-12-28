// Sessions and CSRF on real PostgreSQL (story 7.4; AD-14). The 12 h fixed
// lifetime (no request extends a session; at 12 h + 1 s it no longer
// authenticates), sign-out followed by a replay of the captured cookie, and
// the CSRF negatives through `buildApp` on an owner mutation and on sign-in,
// each refused with 403, no state change and no database access, next to the
// legitimate requests that succeed. The rate limiter is off here, as in every
// test outside auth-throttling.integration.test.ts.
import { CSRF_HEADER } from "@portfolio/contracts";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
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
  printedUri,
  sameOrigin,
  ScriptedIo,
  SESSION_COOKIE,
  signIn,
  type AdminHandle,
  verify,
} from "#api/testing/owner-fixture.js";
import {
  buildTestApp,
  TEST_AUTH_ORIGIN,
  TEST_CSRF_HEADERS,
} from "#api/testing/test-app.js";
import { codeFromUri } from "#api/testing/totp.js";
import { problemBody } from "./problem.js";

const OWNER_ROUTE = "/api/projects";
const CSRF_PASS = TEST_CSRF_HEADERS;
const NEW_PROJECT = JSON.stringify({
  body: { title: { en: "CSRF probe" } },
  governance: {},
});

let db: TestDatabase;
let dir: string;
let database: Database;
let app: FastifyInstance;
let admin: AdminHandle;
let uri: string;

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
    logStream: { write: () => undefined },
  });
  admin = adminHandle(db.url(ADMIN_ROLE));
  const io = new ScriptedIo([OWNER_PASSWORD, OWNER_PASSWORD], [enrolmentCode]);
  await createOwner(admin.deps(io), { email: OWNER_EMAIL, name: "Owner" });
  uri = printedUri(io.output);
});

afterAll(async () => {
  await app?.close();
  await database?.destroy();
  await admin?.destroy();
  await db?.drop();
  if (dir) await removeDir(dir);
});

beforeEach(async () => {
  await query(
    db.admin(),
    `DELETE FROM totp_claim; DELETE FROM "session"; DELETE FROM verification`,
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function count(table: string): Promise<number> {
  const { rows } = await query<{ n: number }>(
    db.admin(),
    `SELECT count(*)::int AS n FROM ${table}`,
  );
  return rows[0].n;
}

function ownerRoute(cookie: string): Promise<LightMyRequestResponse> {
  return app.inject({ url: OWNER_ROUTE, headers: { cookie } });
}

function getSession(cookie: string): Promise<LightMyRequestResponse> {
  return app.inject({ url: `${AUTH}/get-session`, headers: { cookie } });
}

interface StoredSession {
  readonly expiresAt: Date;
  readonly lifetime: number;
}

async function storedSession(): Promise<StoredSession> {
  const { rows } = await query<StoredSession>(
    db.admin(),
    `SELECT "expiresAt",
            extract(epoch FROM "expiresAt" - "createdAt")::int AS lifetime
       FROM "session"`,
  );
  expect(rows).toHaveLength(1);
  return rows[0];
}

describe("sessions (AD-14 Option A)", () => {
  it("a fixed 12 h lifetime: no request extends it, and at 12 h + 1 s it no longer authenticates", async () => {
    const session = await ownerSession(app, uri);
    const created = await storedSession();
    expect(created.lifetime).toBe(12 * 60 * 60);

    // Only Date is faked: timers and the database client keep real time.
    vi.useFakeTimers({ toFake: ["Date"] });
    // 11 h 59 min after creation.
    vi.setSystemTime(created.expiresAt.getTime() - 60_000);
    const late = await getSession(session);
    expect(late.statusCode).toBe(200);
    expect(
      (late.json() as { session: { expiresAt: string } }).session.expiresAt,
    ).toBe(created.expiresAt.toISOString());
    expect((await ownerRoute(session)).statusCode).toBe(200);
    expect((await storedSession()).expiresAt).toEqual(created.expiresAt);
    // The session cookie is never re-issued with a later expiry.
    expect(late.headers["set-cookie"]).toBeUndefined();

    vi.setSystemTime(created.expiresAt.getTime() + 1_000);
    // The owner check first, while the expired row still exists: it is the
    // check itself that refuses the session.
    expect(await count(`"session"`)).toBe(1);
    const owner = await ownerRoute(session);
    expect(owner.statusCode).toBe(401);
    expect(owner.body).toBe(problemBody("unauthenticated"));
    const expired = await getSession(session);
    expect(expired.statusCode).toBe(200);
    expect(expired.body).toBe("null");
  });

  it("sign-out, then a replay of the captured cookie: get-session null, owner routes 401", async () => {
    const session = await ownerSession(app, uri);
    expect((await ownerRoute(session)).statusCode).toBe(200);
    const out = await app.inject({
      method: "POST",
      url: `${AUTH}/sign-out`,
      headers: { ...CSRF_PASS, cookie: session },
    });
    expect(out.statusCode).toBe(200);
    expect(await count(`"session"`)).toBe(0);
    expect(await count("session_mfa")).toBe(0);

    const replayed = await getSession(session);
    expect(replayed.statusCode).toBe(200);
    expect(replayed.body).toBe("null");
    const owner = await ownerRoute(session);
    expect(owner.statusCode).toBe(401);
    expect(owner.body).toBe(problemBody("unauthenticated"));
    // A second sign-out with the dead cookie changes nothing either.
    const again = await app.inject({
      method: "POST",
      url: `${AUTH}/sign-out`,
      headers: { ...CSRF_PASS, cookie: session },
    });
    expect(again.statusCode).not.toBe(500);
    expect((await ownerRoute(session)).statusCode).toBe(401);
  });

  it("a new sign-in ends the browser's earlier session, and no other one (ASVS V7.2.4)", async () => {
    // Three codes in one 30 s step: the clock stands still.
    vi.useFakeTimers({ toFake: ["Date"] });
    const elsewhere = await ownerSession(app, uri, -1);
    const before = await ownerSession(app, uri, 0);
    const { challenge } = await signIn(app);
    const response = await verify(
      app,
      "totp",
      `${challenge}; ${before}`,
      codeFromUri(uri, 1),
    );
    expect(response.statusCode).toBe(200);
    const after = cookieFrom(response, SESSION_COOKIE)!;
    expect((await ownerRoute(after)).statusCode).toBe(200);
    expect((await ownerRoute(before)).statusCode).toBe(401);
    expect((await ownerRoute(elsewhere)).statusCode).toBe(200);
    expect(await count(`"session"`)).toBe(2);
  });

  it("a sign-in removes the sessions that have expired, with their address", async () => {
    await ownerSession(app, uri);
    const { expiresAt } = await storedSession();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(expiresAt.getTime() + 1_000);
    const session = await ownerSession(app, uri);
    expect((await ownerRoute(session)).statusCode).toBe(200);
    expect(await count(`"session"`)).toBe(1);
    expect(await count("session_mfa")).toBe(1);
  });
});

/** Each CSRF negative, as the headers of an otherwise legitimate request. */
const NEGATIVES: [string, Record<string, string>][] = [
  ["a foreign Origin", { ...CSRF_PASS, origin: "https://evil.example" }],
  ["a null Origin", { ...CSRF_PASS, origin: "null" }],
  ["a missing Origin", { [CSRF_HEADER.name]: CSRF_HEADER.value }],
  [
    "Sec-Fetch-Site: cross-site",
    { ...CSRF_PASS, "sec-fetch-site": "cross-site" },
  ],
  ["a missing custom header", { origin: TEST_AUTH_ORIGIN }],
];

describe("CSRF (AD-14, Owner Decision 1)", () => {
  it.each(NEGATIVES)(
    "%s on an owner mutation and on sign-in: 403, no state change, no database access",
    async (_name, headers) => {
      const session = await ownerSession(app, uri);
      const projects = await count("content_item");
      const connect = vi.spyOn(database.pool, "connect");

      const owner = await app.inject({
        method: "POST",
        url: OWNER_ROUTE,
        headers: {
          ...headers,
          cookie: session,
          "content-type": "application/json",
        },
        payload: NEW_PROJECT,
      });
      expect(owner.statusCode).toBe(403);
      expect(owner.body).toBe(problemBody("forbidden"));

      const signIn = await app.inject({
        method: "POST",
        url: `${AUTH}/sign-in/email`,
        headers: { ...headers, "content-type": "application/json" },
        payload: JSON.stringify({
          email: OWNER_EMAIL,
          password: OWNER_PASSWORD,
        }),
      });
      expect(signIn.statusCode).toBe(403);
      expect(signIn.body).toBe(problemBody("forbidden"));
      expect(cookieFrom(signIn, CHALLENGE_COOKIE)).toBeUndefined();

      const signOut = await app.inject({
        method: "POST",
        url: `${AUTH}/sign-out`,
        headers: { ...headers, cookie: session },
      });
      expect(signOut.statusCode).toBe(403);

      expect(connect).not.toHaveBeenCalled();
      connect.mockRestore();
      expect(await count("content_item")).toBe(projects);
      expect(await count("verification")).toBe(0);
      // The session survived the refused sign-out.
      expect((await ownerRoute(session)).statusCode).toBe(200);
    },
  );

  it("the legitimate requests succeed: sign-in, an owner mutation, sign-out", async () => {
    const challenge = await app.inject({
      method: "POST",
      url: `${AUTH}/sign-in/email`,
      headers: sameOrigin(),
      payload: JSON.stringify({ email: OWNER_EMAIL, password: OWNER_PASSWORD }),
    });
    expect(challenge.statusCode).toBe(200);
    expect(cookieFrom(challenge, CHALLENGE_COOKIE)).toBeDefined();

    const session = await ownerSession(app, uri);
    const created = await app.inject({
      method: "POST",
      url: OWNER_ROUTE,
      headers: { ...sameOrigin(session), "sec-fetch-site": "same-origin" },
      payload: NEW_PROJECT,
    });
    expect(created.statusCode).toBe(201);

    const out = await app.inject({
      method: "POST",
      url: `${AUTH}/sign-out`,
      headers: { ...CSRF_PASS, cookie: session },
    });
    expect(out.statusCode).toBe(200);
  });

  it("passing the guard grants nothing: a mutation without a session is 401", async () => {
    const response = await app.inject({
      method: "POST",
      url: OWNER_ROUTE,
      headers: sameOrigin(),
      payload: NEW_PROJECT,
    });
    expect(response.statusCode).toBe(401);
    expect(response.body).toBe(problemBody("unauthenticated"));
  });

  it("reads stay exempt: get-session and an owner GET answer a cross-site read", async () => {
    const session = await ownerSession(app, uri);
    const foreign = {
      origin: "https://evil.example",
      "sec-fetch-site": "cross-site",
      cookie: session,
    };
    expect(
      (await app.inject({ url: OWNER_ROUTE, headers: foreign })).statusCode,
    ).toBe(200);
    expect(
      (await app.inject({ url: `${AUTH}/get-session`, headers: foreign }))
        .statusCode,
    ).toBe(200);
  });
});
