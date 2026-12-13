// Throttling, lockout and auth events on real PostgreSQL (story 7.4; AD-14,
// AD-22). These apps are built with production's rate-limit constant
// (`AUTH_RATE_LIMIT`, the same `createAuth` configuration production.ts
// uses), so the limiter runs with database storage as `portfolio_api`:
//
// - one per-IP limit: the 4th sign-in from one address within 10 s is a 429
//   with `Retry-After`, another address passes; a spoofed `X-Forwarded-For`
//   does not change the bucket under one trusted hop; two IPv6 addresses in
//   one /64 share a bucket;
// - one lockout: 10 failed verifications across challenges, from rotating
//   addresses, lock the factor; a correct code is then refused with 429 and
//   a `Retry-After` of at most 900 s, and the lock expires;
// - no lockout without the password: wrong-password sign-ins and
//   verifications with a missing, forged, tampered or expired challenge leave
//   the lockout state untouched;
// - the framework's lazy pruning deletes expired rows under portfolio_api and
//   keeps live windows; a prune racing a consume of one key (forced overlap)
//   still allows at most the rule's maximum;
// - one structured event per outcome, and no secret, code, cookie, email or
//   IP in any log line.
import { randomUUID } from "node:crypto";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CSRF_HEADER } from "@portfolio/contracts";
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
import { AUTH_RATE_LIMIT } from "#api/production.js";
import {
  adminHandle,
  AUTH,
  CHALLENGE_COOKIE,
  cookieFrom,
  enrolmentCode,
  OWNER_EMAIL,
  OWNER_PASSWORD,
  printedBackupCodes,
  printedUri,
  sameOrigin,
  ScriptedIo,
  SESSION_COOKIE,
  type AdminHandle,
} from "#api/testing/owner-fixture.js";
import {
  buildTestApp,
  TEST_AUTH_ORIGIN,
  TEST_AUTH_SECRET,
} from "#api/testing/test-app.js";
import { codeFromUri } from "#api/testing/totp.js";

const UNKNOWN_EMAIL = "nobody@example.org";
const PAIRS = 5;

let db: TestDatabase;
let dir: string;
let database: Database;
/** Socket address = client (TRUST_PROXY_HOPS=0). */
let direct: FastifyInstance;
/** One trusted proxy hop in front (TRUST_PROXY_HOPS=1, as on staging). */
let proxied: FastifyInstance;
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
  const logStream = { write: (line: string) => void lines.push(line) };
  direct = await buildTestApp({
    database,
    lookups: { count: 0 },
    logStream,
    rateLimit: AUTH_RATE_LIMIT,
  });
  proxied = await buildTestApp({
    database,
    lookups: { count: 0 },
    logStream,
    rateLimit: AUTH_RATE_LIMIT,
    trustProxyHops: 1,
  });
  admin = adminHandle(db.url(ADMIN_ROLE));
  const io = new ScriptedIo([OWNER_PASSWORD, OWNER_PASSWORD], [enrolmentCode]);
  await createOwner(admin.deps(io), { email: OWNER_EMAIL, name: "Owner" });
  uri = printedUri(io.output);
  backupCodes = printedBackupCodes(io.output);
});

afterAll(async () => {
  await direct?.close();
  await proxied?.close();
  await database?.destroy();
  await admin?.destroy();
  await db?.drop();
  if (dir) await removeDir(dir);
});

beforeEach(async () => {
  await query(
    db.admin(),
    `DELETE FROM totp_claim; DELETE FROM "session"; DELETE FROM verification;
     DELETE FROM "rateLimit";
     UPDATE "twoFactor" SET "failedVerificationCount" = 0, "lockedUntil" = NULL`,
  );
});

/** A fresh client address per call: no two requests share a bucket. */
let addresses = 0;
function nextAddress(): string {
  addresses += 1;
  return `198.18.${Math.floor(addresses / 250)}.${(addresses % 250) + 1}`;
}

function signIn(
  app: FastifyInstance,
  remoteAddress: string,
  {
    email = OWNER_EMAIL,
    password = OWNER_PASSWORD,
    headers = {},
  }: {
    email?: string;
    password?: string;
    headers?: Record<string, string>;
  } = {},
): Promise<LightMyRequestResponse> {
  return app.inject({
    method: "POST",
    url: `${AUTH}/sign-in/email`,
    remoteAddress,
    headers: { ...sameOrigin(), ...headers },
    payload: JSON.stringify({ email, password }),
  });
}

async function challengeFrom(remoteAddress = nextAddress()): Promise<string> {
  const response = await signIn(direct, remoteAddress);
  expect(response.statusCode).toBe(200);
  const challenge = cookieFrom(response, CHALLENGE_COOKIE);
  expect(challenge).toBeDefined();
  return challenge as string;
}

function verify(
  kind: "totp" | "backup-code",
  challenge: string | undefined,
  code: string,
  remoteAddress = nextAddress(),
): Promise<LightMyRequestResponse> {
  return direct.inject({
    method: "POST",
    url: `${AUTH}/two-factor/verify-${kind}`,
    remoteAddress,
    headers: sameOrigin(challenge),
    payload: JSON.stringify({ code }),
  });
}

/** `count` distinct 6-digit codes, none of them valid now or in the next steps. */
function wrongCodes(count: number): string[] {
  const valid = new Set(
    [-2, -1, 0, 1, 2, 3].map((offset) => codeFromUri(uri, offset)),
  );
  const codes: string[] = [];
  for (let n = 100_000; codes.length < count; n += 7_919) {
    const code = String(n % 1_000_000).padStart(6, "0");
    if (!valid.has(code) && !codes.includes(code)) codes.push(code);
  }
  return codes;
}

interface LockoutState {
  readonly failed: number | null;
  readonly locked: Date | null;
}

async function lockoutState(): Promise<LockoutState> {
  const { rows } = await query<LockoutState>(
    db.admin(),
    `SELECT "failedVerificationCount" AS failed, "lockedUntil" AS locked
       FROM "twoFactor"`,
  );
  expect(rows).toHaveLength(1);
  return rows[0];
}

async function count(table: string): Promise<number> {
  const { rows } = await query<{ n: number }>(
    db.admin(),
    `SELECT count(*)::int AS n FROM ${table}`,
  );
  return rows[0].n;
}

async function rateLimitKeys(): Promise<string[]> {
  const { rows } = await query<{ key: string }>(
    db.admin(),
    `SELECT key FROM "rateLimit" ORDER BY key`,
  );
  return rows.map((row) => row.key);
}

function expectThrottled(response: LightMyRequestResponse, max: number): void {
  expect(response.statusCode).toBe(429);
  expect(response.json()).toMatchObject({ code: "rate_limited" });
  const retry = Number(response.headers["retry-after"]);
  expect(Number.isInteger(retry)).toBe(true);
  expect(retry).toBeGreaterThanOrEqual(1);
  expect(retry).toBeLessThanOrEqual(max);
}

describe("per-IP rate limit (framework defaults, database storage)", () => {
  it("the 4th sign-in from one address within 10 s is a 429 with Retry-After; another address passes", async () => {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const response = await signIn(direct, "203.0.113.10", {
        email: UNKNOWN_EMAIL,
      });
      expect(response.statusCode, `attempt ${attempt}`).toBe(401);
    }
    const fourth = await signIn(direct, "203.0.113.10", {
      email: UNKNOWN_EMAIL,
    });
    expectThrottled(fourth, 10);
    // Even the right password is refused from that address now.
    expectThrottled(await signIn(direct, "203.0.113.10"), 10);
    const other = await signIn(direct, "203.0.113.11", {
      email: UNKNOWN_EMAIL,
    });
    expect(other.statusCode).toBe(401);
    expect(await rateLimitKeys()).toEqual([
      "203.0.113.10|/sign-in/email",
      "203.0.113.11|/sign-in/email",
    ]);
  });

  it("a spoofed X-Forwarded-For does not change the bucket under one trusted hop", async () => {
    const statuses: number[] = [];
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const response = await signIn(proxied, "10.0.0.1", {
        email: UNKNOWN_EMAIL,
        // The client's own copy first; the proxy appends the real address.
        headers: { "x-forwarded-for": `192.0.2.${attempt}, 203.0.113.20` },
      });
      statuses.push(response.statusCode);
      if (attempt === 4) expectThrottled(response, 10);
    }
    expect(statuses).toEqual([401, 401, 401, 429]);
    // The bucket is the real client's: not the spoofed entries, not the
    // proxy, not a shared no-IP bucket.
    expect(await rateLimitKeys()).toEqual(["203.0.113.20|/sign-in/email"]);
  });

  it("two IPv6 addresses in one /64 share a bucket; another /64 does not", async () => {
    const statuses: number[] = [];
    for (const address of [
      "2001:db8:aa:bb::1",
      "2001:db8:aa:bb::2",
      "2001:db8:aa:bb:ffff:ffff:ffff:fffe",
      "2001:db8:aa:bb::1",
    ]) {
      const response = await signIn(direct, address, { email: UNKNOWN_EMAIL });
      statuses.push(response.statusCode);
    }
    expect(statuses).toEqual([401, 401, 401, 429]);
    const other = await signIn(direct, "2001:db8:aa:bc::1", {
      email: UNKNOWN_EMAIL,
    });
    expect(other.statusCode).toBe(401);
    expect(await rateLimitKeys()).toEqual([
      "2001:0db8:00aa:00bb:0000:0000:0000:0000|/sign-in/email",
      "2001:0db8:00aa:00bc:0000:0000:0000:0000|/sign-in/email",
    ]);
  });

  it("the second-factor routes have their own limit (3 per 10 s per address)", async () => {
    const challenge = await challengeFrom();
    const codes = wrongCodes(4);
    const statuses: number[] = [];
    for (const code of codes) {
      statuses.push(
        (await verify("totp", challenge, code, "203.0.113.30")).statusCode,
      );
    }
    expect(statuses).toEqual([401, 401, 401, 429]);
    // The throttled attempt never reached the framework: 3 failures counted.
    expect((await lockoutState()).failed).toBe(3);
  });
});

describe("two-factor lockout (framework defaults: 10 failures, 900 s)", () => {
  it("10 failures across challenges from rotating addresses lock the factor: a correct code is refused with Retry-After ≤ 900, and the lock expires", async () => {
    const codes = wrongCodes(10);
    for (const batch of [codes.slice(0, 5), codes.slice(5)]) {
      const challenge = await challengeFrom();
      for (const code of batch) {
        const response = await verify("totp", challenge, code);
        expect(response.statusCode).toBe(401);
      }
    }
    const locked = await lockoutState();
    expect(locked.failed).toBe(10);
    expect(locked.locked).not.toBeNull();

    const challenge = await challengeFrom();
    const refused = await verify("totp", challenge, codeFromUri(uri));
    expectThrottled(refused, 900);
    expect(Number(refused.headers["retry-after"])).toBeGreaterThan(890);
    expect(cookieFrom(refused, SESSION_COOKIE)).toBeUndefined();
    const backup = await verify("backup-code", challenge, backupCodes[0]);
    expectThrottled(backup, 900);
    expect(await count(`"session"`)).toBe(0);

    // The lock always expires: once `lockedUntil` has passed, the Owner
    // signs in and the counter resets.
    await query(
      db.admin(),
      `UPDATE "twoFactor" SET "lockedUntil" = now() - interval '1 second'`,
    );
    const after = await verify(
      "totp",
      await challengeFrom(),
      codeFromUri(uri, 1),
    );
    expect(after.statusCode).toBe(200);
    expect(cookieFrom(after, SESSION_COOKIE)).toBeDefined();
    expect(await lockoutState()).toEqual({ failed: 0, locked: null });
  });

  it("the lockout's Retry-After counts down from lockedUntil", async () => {
    await query(
      db.admin(),
      `UPDATE "twoFactor" SET "failedVerificationCount" = 10,
              "lockedUntil" = now() + interval '120 seconds'`,
    );
    const refused = await verify(
      "totp",
      await challengeFrom(),
      codeFromUri(uri),
    );
    expectThrottled(refused, 900);
    const retry = Number(refused.headers["retry-after"]);
    expect(retry).toBeGreaterThanOrEqual(115);
    expect(retry).toBeLessThanOrEqual(121);
  });
});

describe("no lockout without the password", () => {
  it("wrong passwords and missing, forged, tampered or expired challenges never advance or trigger the lockout", async () => {
    const codes = wrongCodes(12);
    // Wrong-password sign-ins: no challenge, nothing counted.
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const response = await signIn(direct, nextAddress(), {
        password: `wrong password ${attempt}`,
      });
      expect(response.statusCode).toBe(401);
      expect(cookieFrom(response, CHALLENGE_COOKIE)).toBeUndefined();
    }
    // A real challenge's cookie, its signature then kept on another value.
    const real = await challengeFrom();
    const [name, value] = real.split("=");
    const signature = decodeURIComponent(value).split(".")[1];
    const tampered = `${name}=${encodeURIComponent(`${randomUUID()}.${signature}`)}`;
    const forged = [
      undefined,
      `${CHALLENGE_COOKIE}=${randomUUID()}`,
      `${CHALLENGE_COOKIE}=${randomUUID()}.${"A".repeat(43)}=`,
      tampered,
    ];
    for (const challenge of forged) {
      for (const code of codes) {
        const response = await verify("totp", challenge, code);
        expect(response.statusCode).toBe(401);
      }
      const backup = await verify("backup-code", challenge, "aaaaa-bbbbb");
      expect(backup.statusCode).toBe(401);
    }
    // An expired challenge (it needed the password, but it has lapsed).
    await query(
      db.admin(),
      `UPDATE verification SET "expiresAt" = now() - interval '1 second'`,
    );
    for (const code of codes) {
      expect((await verify("totp", real, code)).statusCode).toBe(401);
    }
    expect(await lockoutState()).toEqual({ failed: 0, locked: null });
    expect(await count("totp_claim")).toBe(0);

    // The Owner still signs in with the password and a TOTP code.
    const signedIn = await verify(
      "totp",
      await challengeFrom(),
      codeFromUri(uri),
    );
    expect(signedIn.statusCode).toBe(200);
    expect(cookieFrom(signedIn, SESSION_COOKIE)).toBeDefined();
  });
});

describe("lazy pruning under portfolio_api (Owner Decision 4)", () => {
  async function insertRow(
    key: string,
    count: number,
    lastRequest: number,
  ): Promise<void> {
    await query(
      db.admin(),
      `INSERT INTO "rateLimit" (id, key, count, "lastRequest")
       VALUES ($1, $2, $3, $4)`,
      [randomUUID(), key, count, lastRequest],
    );
  }

  async function row(
    key: string,
  ): Promise<{ count: number; lastRequest: string } | undefined> {
    const { rows } = await query<{ count: number; lastRequest: string }>(
      db.admin(),
      `SELECT count, "lastRequest" FROM "rateLimit" WHERE key = $1`,
      [key],
    );
    return rows[0];
  }

  function getSession(remoteAddress: string): Promise<LightMyRequestResponse> {
    return direct.inject({ url: `${AUTH}/get-session`, remoteAddress });
  }

  it("a window reset deletes the rows older than the longest window and keeps every live one", async () => {
    const now = Date.now();
    const old = "192.0.2.1|/sign-in/email";
    const live = "192.0.2.2|/sign-in/email";
    const trigger = "192.0.2.3|/get-session";
    await insertRow(old, 3, now - 61_000);
    await insertRow(live, 2, now - 5_000);
    await insertRow(trigger, 50, now - 11_000);

    expect((await getSession("192.0.2.3")).statusCode).toBe(200);

    expect(await row(old)).toBeUndefined();
    expect(await row(live)).toEqual({
      count: 2,
      lastRequest: String(now - 5_000),
    });
    expect((await row(trigger))?.count).toBe(1);
    // The live window still counts: one more sign-in, then the limit.
    expect(
      (await signIn(direct, "192.0.2.2", { email: UNKNOWN_EMAIL })).statusCode,
    ).toBe(401);
    expectThrottled(
      await signIn(direct, "192.0.2.2", { email: UNKNOWN_EMAIL }),
      10,
    );
  });

  it("the deletion is the grant's: without DELETE the prune fails silently and the row stays", async () => {
    const now = Date.now();
    const old = "192.0.2.4|/sign-in/email";
    await insertRow(old, 3, now - 61_000);
    await insertRow("192.0.2.5|/get-session", 1, now - 11_000);
    await query(db.admin(), `REVOKE DELETE ON "rateLimit" FROM ${API_ROLE}`);
    try {
      expect((await getSession("192.0.2.5")).statusCode).toBe(200);
    } finally {
      await query(db.admin(), `GRANT DELETE ON "rateLimit" TO ${API_ROLE}`);
    }
    expect(await row(old)).toBeDefined();
  });

  it(`a prune racing a consume of the same key, forced overlap: at most the maximum passes, in ${PAIRS} pairs`, async () => {
    const key = "192.0.2.10|/sign-in/email";
    for (let pair = 0; pair < PAIRS; pair += 1) {
      await query(db.admin(), `DELETE FROM "rateLimit"`);
      const now = Date.now();
      // Expired under every rule, so the prune may delete it, and its count
      // is at the sign-in maximum.
      await insertRow(key, 3, now - 61_000);
      // A window that resets now, so this request prunes.
      await insertRow("192.0.2.11|/get-session", 1, now - 11_000);

      const holder = new pg.Client(db.admin());
      await holder.connect();
      let results: LightMyRequestResponse[];
      let pruned: LightMyRequestResponse;
      try {
        await holder.query("BEGIN");
        await holder.query(
          `SELECT 1 FROM "rateLimit" WHERE key = $1 FOR UPDATE`,
          [key],
        );
        const consumers = Array.from({ length: 4 }, () =>
          signIn(direct, "192.0.2.10", { email: UNKNOWN_EMAIL }),
        );
        const pruning = getSession("192.0.2.11");
        // 4 consumes and the prune all wait on the key's row.
        const deadline = Date.now() + 10_000;
        for (;;) {
          const { rows } = await query<{ n: number }>(
            db.admin(),
            `SELECT count(*)::int AS n FROM pg_stat_activity
              WHERE datname = current_database() AND usename = $1
                AND wait_event_type = 'Lock'`,
            [API_ROLE],
          );
          if (rows[0].n >= 5) break;
          if (Date.now() > deadline) {
            throw new Error(`only ${rows[0].n} of 5 requests waited`);
          }
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
        await holder.query("COMMIT");
        results = await Promise.all(consumers);
        pruned = await pruning;
      } finally {
        await holder.end();
      }
      expect(pruned.statusCode).toBe(200);
      const passed = results.filter((response) => response.statusCode !== 429);
      expect(passed.length, `pair ${pair}`).toBeGreaterThanOrEqual(1);
      expect(passed.length, `pair ${pair}`).toBeLessThanOrEqual(3);
      for (const response of passed) expect(response.statusCode).toBe(401);
      expect((await row(key))?.count ?? 0).toBeLessThanOrEqual(3);
    }
  });
});

describe("auth events (AD-14 logging)", () => {
  interface EventLine {
    readonly event: string;
    readonly outcome: string;
    readonly method?: string;
    readonly reqId?: unknown;
  }

  function events(): EventLine[] {
    return lines
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .filter((line) => typeof line.event === "string")
      .map((line) => line as unknown as EventLine);
  }

  it("one event per outcome; no password, code, cookie, email, secret or IP in any line", async () => {
    lines.length = 0;
    const submitted: string[] = [];
    const ips: string[] = [];
    const from = () => {
      const address = nextAddress();
      ips.push(address);
      return address;
    };

    // auth.sign_in.password: refused, success, throttled.
    const wrong = "a wrong password 7f3c";
    submitted.push(wrong, OWNER_PASSWORD);
    await signIn(direct, from(), { password: wrong });
    const passwordAddress = from();
    const first = await signIn(direct, passwordAddress);
    const challenge = cookieFrom(first, CHALLENGE_COOKIE) as string;
    await signIn(direct, passwordAddress);
    await signIn(direct, passwordAddress);
    expectThrottled(await signIn(direct, passwordAddress), 10);
    // Refused by the CSRF guard: a refusal too.
    await signIn(direct, from(), {
      headers: { origin: "https://evil.example" },
    });

    // auth.sign_in.second_factor (totp): refused, success.
    const [bad] = wrongCodes(1);
    const good = codeFromUri(uri);
    submitted.push(bad, good);
    await verify("totp", challenge, bad, from());
    const signedIn = await verify("totp", challenge, good, from());
    const session = cookieFrom(signedIn, SESSION_COOKIE) as string;
    expect(session).toBeDefined();

    // throttled: the 4th verification from one address.
    const verifyAddress = from();
    const extra = wrongCodes(5).slice(1, 4);
    submitted.push(...extra);
    const second = await challengeFrom(from());
    for (const code of extra) await verify("totp", second, code, verifyAddress);
    expectThrottled(await verify("totp", second, extra[0], verifyAddress), 10);

    // backup_code: success, which also logs auth.backup_code.used.
    const backupCode = backupCodes[1];
    submitted.push(backupCode);
    const third = await challengeFrom(from());
    const backup = await verify("backup-code", third, backupCode, from());
    expect(backup.statusCode).toBe(200);

    // locked.
    await query(
      db.admin(),
      `UPDATE "twoFactor" SET "failedVerificationCount" = 10,
              "lockedUntil" = now() + interval '60 seconds'`,
    );
    const lockedCode = codeFromUri(uri, 1);
    submitted.push(lockedCode);
    const locked = await verify(
      "totp",
      await challengeFrom(from()),
      lockedCode,
      from(),
    );
    expect(locked.statusCode).toBe(429);

    // auth.sign_out: refused (no CSRF header), success.
    const outAddress = from();
    const refusedOut = await direct.inject({
      method: "POST",
      url: `${AUTH}/sign-out`,
      remoteAddress: outAddress,
      headers: { origin: TEST_AUTH_ORIGIN, cookie: session },
    });
    expect(refusedOut.statusCode).toBe(403);
    const out = await direct.inject({
      method: "POST",
      url: `${AUTH}/sign-out`,
      remoteAddress: outAddress,
      headers: {
        origin: TEST_AUTH_ORIGIN,
        [CSRF_HEADER.name]: CSRF_HEADER.value,
        cookie: session,
      },
    });
    expect(out.statusCode).toBe(200);

    const logged = events();
    expect(
      logged.map(({ event, outcome, method }) =>
        method === undefined
          ? `${event} ${outcome}`
          : `${event} ${outcome} ${method}`,
      ),
    ).toEqual([
      "auth.sign_in.password refused",
      "auth.sign_in.password success",
      "auth.sign_in.password success",
      "auth.sign_in.password success",
      "auth.sign_in.password throttled",
      "auth.sign_in.password refused",
      "auth.sign_in.second_factor refused totp",
      "auth.sign_in.second_factor success totp",
      "auth.sign_in.password success",
      "auth.sign_in.second_factor refused totp",
      "auth.sign_in.second_factor refused totp",
      "auth.sign_in.second_factor refused totp",
      "auth.sign_in.second_factor throttled totp",
      "auth.sign_in.password success",
      "auth.sign_in.second_factor success backup_code",
      "auth.backup_code.used success backup_code",
      "auth.sign_in.password success",
      "auth.sign_in.second_factor locked totp",
      "auth.sign_out refused",
      "auth.sign_out success",
    ]);
    for (const line of logged) {
      expect(typeof line.reqId).toBe("string");
      expect(Object.keys(line).sort()).toEqual(
        expect.arrayContaining(["event", "outcome", "reqId"]),
      );
    }

    const joined = lines.join("\n");
    for (const value of submitted) {
      // A code is a JSON string wherever it would appear.
      expect(joined).not.toContain(`"${value}"`);
      if (value.length > 6) expect(joined).not.toContain(value);
    }
    for (const cookie of [session, challenge]) {
      expect(joined).not.toContain(decodeURIComponent(cookie.split("=")[1]));
      expect(joined).not.toContain(cookie.split("=")[1]);
    }
    expect(joined).not.toContain(CHALLENGE_COOKIE);
    expect(joined).not.toContain(SESSION_COOKIE);
    expect(joined).not.toContain(OWNER_EMAIL);
    expect(joined).not.toContain(TEST_AUTH_SECRET);
    for (const ip of ips) expect(joined).not.toContain(ip);
  });
});
