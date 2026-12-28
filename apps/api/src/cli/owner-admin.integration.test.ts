// The admin CLI's commands on real PostgreSQL (story 7.1; Owner Decisions 3
// and 4), on portfolio_admin, against the test root's HTTP surface. Covers
// the acceptance criteria: concurrent `owner create`, failures after the
// first write, revocation by every credential command, and the admin role's
// reach (auth tables, and two columns of site_state for post-restore).
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import { sql, type Kysely } from "kysely";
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
import { CREDENTIAL_LOCK_KEY } from "#api/adapters/auth/credential-marker.js";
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
import {
  adminHandle,
  cookieFrom,
  enrolmentCode,
  OWNER_EMAIL,
  OWNER_PASSWORD,
  ownerSession,
  ownerSessionWithCode,
  printedBackupCodes,
  printedUri,
  recordedEnrolmentCode,
  ScriptedIo,
  SESSION_COOKIE,
  signIn,
  verify,
  unusedCode,
  type AdminHandle,
} from "#api/testing/owner-fixture.js";
import { buildTestApp } from "#api/testing/test-app.js";
import { codeFromUri, stepAt, TOTP_PERIOD_MS } from "#api/testing/totp.js";
import {
  AdminError,
  createOwner,
  enrolTotp,
  postRestore,
  revokeSessions,
  rotateBackupCodes,
  setPassword,
} from "./owner-admin.js";

const NEW_PASSWORD = "another long passphrase";

let db: TestDatabase;
let dir: string;
let database: Database;
let app: FastifyInstance;
let admin: AdminHandle;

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
});

afterAll(async () => {
  await app?.close();
  await database?.destroy();
  await admin?.destroy();
  await db?.drop();
  if (dir) await removeDir(dir);
});

/**
 * Every test starts without an Owner, and its clock stands still: the test's
 * authenticator and the API in this process read the same `Date`, so no 30 s
 * step can pass between taking a code and verifying it. Only `Date` is faked:
 * timers, the database client and the database's own clock keep real time.
 */
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  await query(db.admin(), `DELETE FROM "user"; DELETE FROM verification`);
});

afterEach(() => {
  vi.useRealTimers();
});

async function count(table: string): Promise<number> {
  const { rows } = await query<{ n: number }>(
    db.admin(),
    `SELECT count(*)::int AS n FROM ${table}`,
  );
  return rows[0].n;
}

/** The auth tables' row counts. */
async function authRows() {
  return {
    user: await count(`"user"`),
    account: await count("account"),
    twoFactor: await count(`"twoFactor"`),
    session: await count(`"session"`),
    stamp: await count("session_mfa"),
  };
}

const NOTHING = { user: 0, account: 0, twoFactor: 0, session: 0, stamp: 0 };

/**
 * The authenticator codes this test has spent: the enrolment's and each
 * sign-in's (story 8.3). The replay guard keeps each claimed for 150 s.
 */
let usedCodes = new Set<string>();

/** Creates the Owner and returns what the CLI printed. */
async function create(): Promise<{ uri: string; backupCodes: string[] }> {
  usedCodes = new Set();
  const io = new ScriptedIo(
    [OWNER_PASSWORD, OWNER_PASSWORD],
    [recordedEnrolmentCode(usedCodes)],
  );
  await createOwner(admin.deps(io), { email: OWNER_EMAIL, name: "Owner" });
  return {
    uri: printedUri(io.output),
    backupCodes: printedBackupCodes(io.output),
  };
}

/** Two stamped sessions, one per factor, signed in over HTTP. */
async function twoSessions(uri: string, backupCode: string): Promise<string[]> {
  const code = codeFromUri(uri, -1);
  usedCodes.add(code);
  const totp = await ownerSessionWithCode(app, code);
  const { challenge } = await signIn(app);
  const response = await verify(app, "backup-code", challenge, backupCode);
  const backup = cookieFrom(response, SESSION_COOKIE);
  expect(backup).toBeDefined();
  expect(await count("session_mfa")).toBe(2);
  return [totp, backup as string];
}

async function ownerStatus(cookie: string): Promise<number> {
  return (await app.inject({ url: "/api/projects", headers: { cookie } }))
    .statusCode;
}

describe("owner create", () => {
  it("creates one fully enrolled Owner; prints the URI, then 10 backup codes; leaves no session", async () => {
    const io = new ScriptedIo(
      [OWNER_PASSWORD, OWNER_PASSWORD],
      [
        (output) => {
          // Codes are not printed before the factor is verified.
          expect(printedBackupCodes(output)).toEqual([]);
          return enrolmentCode(output);
        },
      ],
    );
    await createOwner(admin.deps(io), { email: OWNER_EMAIL, name: "Owner" });
    expect(printedBackupCodes(io.output)).toHaveLength(10);
    expect(await authRows()).toEqual({
      ...NOTHING,
      user: 1,
      account: 1,
      twoFactor: 1,
    });
    const { rows } = await query(
      db.admin(),
      `SELECT u."twoFactorEnabled" AS enabled, t.verified, a."providerId" AS provider
         FROM "user" u JOIN "twoFactor" t ON t."userId" = u.id
         JOIN account a ON a."userId" = u.id`,
    );
    expect(rows).toEqual([
      { enabled: true, verified: true, provider: "credential" },
    ]);
    // The CLI's output never holds a session cookie or token.
    expect(io.output).not.toContain(SESSION_COOKIE);
  });

  it("two concurrent runs: exactly one enrolled Owner; the other exits with an error, leaving nothing", async () => {
    const run = () => {
      const io = new ScriptedIo(
        [OWNER_PASSWORD, OWNER_PASSWORD],
        [enrolmentCode],
      );
      return createOwner(admin.deps(io), {
        email: OWNER_EMAIL,
        name: "Owner",
      }).then(
        () => "created",
        (error: unknown) => error,
      );
    };
    for (let round = 0; round < 5; round++) {
      await query(db.admin(), `DELETE FROM "user"`);
      const outcomes = await Promise.all([run(), run()]);
      expect(outcomes.filter((outcome) => outcome === "created")).toHaveLength(
        1,
      );
      const failure = outcomes.find((outcome) => outcome !== "created");
      expect(failure).toBeInstanceOf(AdminError);
      expect((failure as Error).message).toBe("An Owner already exists.");
      expect(await authRows()).toEqual({
        ...NOTHING,
        user: 1,
        account: 1,
        twoFactor: 1,
      });
    }
  });

  it("a second Owner is refused, with a different email too", async () => {
    await create();
    const io = new ScriptedIo(
      [OWNER_PASSWORD, OWNER_PASSWORD],
      [enrolmentCode],
    );
    await expect(
      createOwner(admin.deps(io), { email: "other@example.org", name: "X" }),
    ).rejects.toThrow("An Owner already exists.");
    expect(await count(`"user"`)).toBe(1);
  });

  it("an Owner left without a factor (a hard kill) is refused with the way out", async () => {
    await create();
    await query(db.admin(), `UPDATE "user" SET "twoFactorEnabled" = false`);
    const io = new ScriptedIo([OWNER_PASSWORD, OWNER_PASSWORD], []);
    await expect(
      createOwner(admin.deps(io), { email: OWNER_EMAIL, name: "Owner" }),
    ).rejects.toThrow(
      "An Owner exists without a second factor: run `totp enrol` to finish it.",
    );
    expect(await count(`"user"`)).toBe(1);
  });

  it("the account insert is refused after the user row is written: no user remains", async () => {
    await query(db.admin(), `REVOKE INSERT ON account FROM ${ADMIN_ROLE}`);
    try {
      const io = new ScriptedIo([OWNER_PASSWORD, OWNER_PASSWORD], []);
      await expect(
        createOwner(admin.deps(io), { email: OWNER_EMAIL, name: "Owner" }),
      ).rejects.toThrow("Creating the Owner failed.");
    } finally {
      await query(db.admin(), `GRANT INSERT ON account TO ${ADMIN_ROLE}`);
    }
    expect(await authRows()).toEqual(NOTHING);
  });

  it.each([
    ["the enrolment is aborted at the code prompt", []],
    ["three wrong codes", ["000000", "000001", "000002"]],
  ])("%s: no user remains", async (_name, lines) => {
    const io = new ScriptedIo([OWNER_PASSWORD, OWNER_PASSWORD], lines);
    await expect(
      createOwner(admin.deps(io), { email: OWNER_EMAIL, name: "Owner" }),
    ).rejects.toBeInstanceOf(Error);
    expect(await authRows()).toEqual(NOTHING);
    expect(await count("totp_claim")).toBe(0);
  });

  it.each([
    ["mismatched passwords", [OWNER_PASSWORD, "something else entirely"]],
    ["a short password", ["short", "short"]],
    ["a common password", ["Password1", "Password1"]],
  ])("%s: refused before any write", async (_name, secrets) => {
    const io = new ScriptedIo(secrets, []);
    await expect(
      createOwner(admin.deps(io), { email: OWNER_EMAIL, name: "Owner" }),
    ).rejects.toBeInstanceOf(AdminError);
    expect(await authRows()).toEqual(NOTHING);
  });
});

describe("a TOTP step boundary between the code and its verification", () => {
  /** The last millisecond of the current step. */
  const stepEnd = () => (stepAt() + 1) * TOTP_PERIOD_MS - 1;

  it("the previous step's code: accepted up to the boundary, refused 1 ms later", async () => {
    vi.setSystemTime(stepEnd());
    const { uri } = await create();
    const code = codeFromUri(uri, -1);
    const late = await signIn(app);
    const inTime = await ownerSessionWithCode(app, code);
    expect(await ownerStatus(inTime)).toBe(200);

    // Unclaimed again, so that only its age can refuse the code.
    await query(db.admin(), "DELETE FROM totp_claim");
    vi.setSystemTime(Date.now() + 1);
    const refused = await verify(app, "totp", late.challenge, code);
    expect(refused.statusCode).toBe(401);
    expect(cookieFrom(refused, SESSION_COOKIE)).toBeUndefined();
    expect(await count(`"session"`)).toBe(1);
  });

  it("the current step's code: still accepted after the boundary, once", async () => {
    vi.setSystemTime(stepEnd());
    const { uri } = await create();
    const code = codeFromUri(uri);
    const first = await signIn(app);
    const second = await signIn(app);

    vi.setSystemTime(Date.now() + 1);
    const accepted = await verify(app, "totp", first.challenge, code);
    expect(accepted.statusCode).toBe(200);
    const replayed = await verify(app, "totp", second.challenge, code);
    expect(replayed.statusCode).toBe(401);
    expect(await count(`"session"`)).toBe(1);
  });
});

describe("credential commands revoke every session first and last", () => {
  it("password set: the old password stops working, the new one works; no session or stamp remains", async () => {
    const { uri, backupCodes } = await create();
    const sessions = await twoSessions(uri, backupCodes[0]);
    const io = new ScriptedIo([NEW_PASSWORD, NEW_PASSWORD]);
    await setPassword(admin.deps(io));
    expect(await count(`"session"`)).toBe(0);
    expect(await count("session_mfa")).toBe(0);
    for (const cookie of sessions) expect(await ownerStatus(cookie)).toBe(401);
    expect((await signIn(app)).response.statusCode).toBe(401);
    expect((await signIn(app, NEW_PASSWORD)).response.statusCode).toBe(200);
  });

  it("password set revokes pending sign-in challenges: one obtained before cannot be completed after", async () => {
    const { uri } = await create();
    const { challenge } = await signIn(app);
    expect(challenge).toBeDefined();
    const io = new ScriptedIo([NEW_PASSWORD, NEW_PASSWORD]);
    await setPassword(admin.deps(io));
    const response = await verify(app, "totp", challenge, codeFromUri(uri, -1));
    expect(response.statusCode).toBe(401);
    expect(cookieFrom(response, SESSION_COOKIE)).toBeUndefined();
    expect(await count(`"session"`)).toBe(0);
    expect(await count("verification")).toBe(0);
  });

  it("password set failing after its first write: no session remains, the password is unchanged", async () => {
    const { uri, backupCodes } = await create();
    await twoSessions(uri, backupCodes[0]);
    await query(db.admin(), `REVOKE UPDATE ON account FROM ${ADMIN_ROLE}`);
    try {
      const io = new ScriptedIo([NEW_PASSWORD, NEW_PASSWORD]);
      await expect(setPassword(admin.deps(io))).rejects.toThrow(
        "Setting the password failed.",
      );
    } finally {
      await query(db.admin(), `GRANT UPDATE ON account TO ${ADMIN_ROLE}`);
    }
    expect(await count(`"session"`)).toBe(0);
    expect((await signIn(app)).response.statusCode).toBe(200);
  });

  it("totp enrol: a new factor; the old one, its codes and every session are gone", async () => {
    const { uri, backupCodes } = await create();
    const sessions = await twoSessions(uri, backupCodes[0]);
    const io = new ScriptedIo([OWNER_PASSWORD], [enrolmentCode]);
    await enrolTotp(admin.deps(io));
    const next = printedUri(io.output);
    expect(next).not.toBe(uri);
    expect(await count(`"session"`)).toBe(0);
    for (const cookie of sessions) expect(await ownerStatus(cookie)).toBe(401);
    // The old authenticator and backup codes no longer verify.
    const old = await signIn(app);
    expect(
      (await verify(app, "totp", old.challenge, codeFromUri(uri, -1)))
        .statusCode,
    ).toBe(401);
    const oldCode = await signIn(app);
    expect(
      (await verify(app, "backup-code", oldCode.challenge, backupCodes[1]))
        .statusCode,
    ).toBe(401);
    // The new ones do.
    const session = await ownerSession(app, next, -1);
    expect(await ownerStatus(session)).toBe(200);
    const fresh = await signIn(app);
    const code = printedBackupCodes(io.output)[0];
    expect(
      (await verify(app, "backup-code", fresh.challenge, code)).statusCode,
    ).toBe(200);
  });

  it("totp enrol aborted after removing the factor: no session remains and sign-in fails closed", async () => {
    const { uri, backupCodes } = await create();
    await twoSessions(uri, backupCodes[0]);
    const io = new ScriptedIo([OWNER_PASSWORD], []);
    await expect(enrolTotp(admin.deps(io))).rejects.toBeInstanceOf(Error);
    expect(await count(`"session"`)).toBe(0);
    const { response } = await signIn(app);
    expect(response.statusCode).toBe(401);
    expect(await count(`"session"`)).toBe(0);
  });

  it("totp enrol with a wrong current password changes nothing", async () => {
    const { uri, backupCodes } = await create();
    await twoSessions(uri, backupCodes[0]);
    const io = new ScriptedIo(["not the password"], []);
    await expect(enrolTotp(admin.deps(io))).rejects.toThrow(
      "The password is not correct.",
    );
    expect(await count(`"session"`)).toBe(2);
    expect(await count(`"twoFactor"`)).toBe(1);
  });

  it("backup-codes rotate: the old codes stop working, the new ones work; no session remains", async () => {
    const { uri, backupCodes } = await create();
    const sessions = await twoSessions(uri, backupCodes[0]);
    const io = new ScriptedIo([OWNER_PASSWORD]);
    await rotateBackupCodes(admin.deps(io));
    const rotated = printedBackupCodes(io.output);
    expect(rotated).toHaveLength(10);
    expect(rotated.some((code) => backupCodes.includes(code))).toBe(false);
    expect(await count(`"session"`)).toBe(0);
    for (const cookie of sessions) expect(await ownerStatus(cookie)).toBe(401);
    const old = await signIn(app);
    expect(
      (await verify(app, "backup-code", old.challenge, backupCodes[1]))
        .statusCode,
    ).toBe(401);
    const fresh = await signIn(app);
    expect(
      (await verify(app, "backup-code", fresh.challenge, rotated[0]))
        .statusCode,
    ).toBe(200);
    // TOTP is untouched: the authenticator still signs in, with a code this
    // test has not spent.
    expect(
      await ownerStatus(
        await ownerSessionWithCode(app, unusedCode(uri, usedCodes)),
      ),
    ).toBe(200);
  });

  it("backup-codes rotate failing after its first write: no session remains, the old codes still work", async () => {
    const { uri, backupCodes } = await create();
    await twoSessions(uri, backupCodes[0]);
    await query(db.admin(), `REVOKE UPDATE ON "twoFactor" FROM ${ADMIN_ROLE}`);
    const io = new ScriptedIo([OWNER_PASSWORD]);
    try {
      await expect(rotateBackupCodes(admin.deps(io))).rejects.toThrow(
        "Generating backup codes failed.",
      );
    } finally {
      await query(db.admin(), `GRANT UPDATE ON "twoFactor" TO ${ADMIN_ROLE}`);
    }
    expect(await count(`"session"`)).toBe(0);
    expect(printedBackupCodes(io.output)).toEqual([]);
    const { challenge } = await signIn(app);
    expect(
      (await verify(app, "backup-code", challenge, backupCodes[1])).statusCode,
    ).toBe(200);
  });

  it("sessions revoke: every session and stamp is gone", async () => {
    const { uri, backupCodes } = await create();
    const sessions = await twoSessions(uri, backupCodes[0]);
    await revokeSessions(admin.deps(new ScriptedIo()));
    expect(await count(`"session"`)).toBe(0);
    expect(await count("session_mfa")).toBe(0);
    for (const cookie of sessions) expect(await ownerStatus(cookie)).toBe(401);
  });

  it("every command but owner create needs an Owner", async () => {
    for (const command of [
      setPassword,
      enrolTotp,
      rotateBackupCodes,
      revokeSessions,
    ]) {
      await expect(
        command(admin.deps(new ScriptedIo([OWNER_PASSWORD, OWNER_PASSWORD]))),
      ).rejects.toThrow("No Owner exists.");
    }
  });
});

describe("post-restore (story 11.7)", () => {
  async function siteState(): Promise<{ epoch: string; version: number }> {
    const { rows } = await query<{ epoch: string; version: number }>(
      db.admin(),
      "SELECT db_epoch AS epoch, content_version::int AS version FROM site_state",
    );
    return rows[0];
  }

  it("raises the version above the restored and the deployed one, with a new epoch each time", async () => {
    // The restored version is 45; the matrix's row, then N equal and below.
    await query(db.admin(), "UPDATE site_state SET content_version = 45");
    const epochs = new Set([(await siteState()).epoch]);
    for (const [deployedVersion, expected] of [
      [50, 51],
      [51, 52],
      [3, 53],
    ]) {
      const io = new ScriptedIo();
      await postRestore(admin.deps(io), { deployedVersion });
      const state = await siteState();
      expect(state.version).toBe(expected);
      expect(io.output).toContain(`The content version is now ${expected};`);
      epochs.add(state.epoch);
    }
    expect(epochs.size).toBe(4);
  });

  it("refuses every old session and pending sign-in; a new sign-in works", async () => {
    const { uri, backupCodes } = await create();
    const sessions = await twoSessions(uri, backupCodes[0]);
    const pending = await signIn(app);
    await postRestore(admin.deps(new ScriptedIo()), { deployedVersion: 0 });
    expect(await count(`"session"`)).toBe(0);
    expect(await count("session_mfa")).toBe(0);
    expect(await count("verification")).toBe(0);
    for (const cookie of sessions) expect(await ownerStatus(cookie)).toBe(401);
    expect(
      (await verify(app, "backup-code", pending.challenge, backupCodes[1]))
        .statusCode,
    ).toBe(401);
    const fresh = await signIn(app);
    expect(
      (await verify(app, "backup-code", fresh.challenge, backupCodes[1]))
        .statusCode,
    ).toBe(200);
  });

  it("is one transaction: a refused site_state update keeps the sessions", async () => {
    const { uri, backupCodes } = await create();
    await twoSessions(uri, backupCodes[0]);
    const before = await siteState();
    await query(
      db.admin(),
      `REVOKE UPDATE (db_epoch) ON site_state FROM ${ADMIN_ROLE}`,
    );
    try {
      await expect(
        postRestore(admin.deps(new ScriptedIo()), { deployedVersion: 0 }),
      ).rejects.toThrow("The post-restore step failed.");
    } finally {
      await query(
        db.admin(),
        `GRANT UPDATE (db_epoch) ON site_state TO ${ADMIN_ROLE}`,
      );
    }
    expect(await count(`"session"`)).toBe(2);
    expect(await siteState()).toEqual(before);
  });

  it("an invalid deployed version is refused before any write", async () => {
    const before = await siteState();
    for (const deployedVersion of [-1, 1.5, Number.NaN]) {
      await expect(
        postRestore(admin.deps(new ScriptedIo()), { deployedVersion }),
      ).rejects.toThrow("The deployed version must be a whole number.");
    }
    expect(await siteState()).toEqual(before);
  });
});

describe("password set racing a password sign-in (credential marker)", () => {
  /** Waits until `count` sessions of the API or admin role wait on an advisory lock. */
  async function parked(count: number): Promise<void> {
    // `Date` stands still in these tests; this clock runs.
    const deadline = performance.now() + 10_000;
    for (;;) {
      const { rows } = await query<{ n: number }>(
        db.admin(),
        `SELECT count(*)::int AS n FROM pg_stat_activity
          WHERE datname = current_database() AND usename = ANY($1)
            AND wait_event_type = 'Lock' AND wait_event = 'advisory'`,
        [[API_ROLE, ADMIN_ROLE]],
      );
      if (rows[0].n >= count) return;
      if (performance.now() > deadline)
        throw new Error(`only ${rows[0].n} parked`);
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  it("forced overlap, 5 pairs: the old password's challenge never yields a stamped session", async () => {
    const { uri } = await create();
    const passwords = Array.from(
      { length: 6 },
      (_, index) => `rotating passphrase ${index}`,
    );
    passwords[0] = OWNER_PASSWORD;
    for (let pair = 0; pair < 5; pair++) {
      const [current, next] = [passwords[pair], passwords[pair + 1]];
      await query(db.admin(), "DELETE FROM totp_claim");
      let signing:
        | Promise<{ response: LightMyRequestResponse; challenge?: string }>
        | undefined;
      let setting: Promise<void> | undefined;
      // Both the sign-in's post-check and the CLI's first revocation wait
      // behind the held lock, then run together.
      await (admin.database.db as Kysely<unknown>)
        .transaction()
        .execute(async (trx) => {
          await sql`SELECT pg_advisory_xact_lock(${CREDENTIAL_LOCK_KEY})`.execute(
            trx,
          );
          signing = signIn(app, current);
          setting = setPassword(admin.deps(new ScriptedIo([next, next])));
          await parked(2);
        });
      await setting;
      const { challenge } = await (signing as NonNullable<typeof signing>);
      if (challenge !== undefined) {
        const response = await verify(app, "totp", challenge, codeFromUri(uri));
        expect(response.statusCode, `pair ${pair}`).toBe(401);
      }
      expect(await count(`"session"`), `pair ${pair}`).toBe(0);
      expect(await count("session_mfa"), `pair ${pair}`).toBe(0);
    }
    // Control: the codes work; the new password signs in.
    await query(db.admin(), "DELETE FROM totp_claim");
    const { challenge } = await signIn(app, passwords[5]);
    const response = await verify(app, "totp", challenge, codeFromUri(uri));
    expect(response.statusCode).toBe(200);
  });
});

describe("portfolio_admin reaches the auth tables and, of site_state, what post-restore needs", () => {
  it.each([
    "SELECT 1 FROM content_item",
    "SELECT 1 FROM published_revision",
    "UPDATE site_state SET dispatch_attempt = 0",
    "INSERT INTO site_state DEFAULT VALUES",
    "DELETE FROM site_state",
    "SELECT 1 FROM slug_registry",
    "INSERT INTO content_item (type) VALUES ('project')",
  ])("%s is refused", async (statement) => {
    await expect(query(db.as(ADMIN_ROLE), statement)).rejects.toMatchObject({
      code: "42501",
    });
  });
});
