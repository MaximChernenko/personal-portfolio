// The TOTP claim statement on real PostgreSQL (story 7.1, Owner Decision 1):
// a deterministic interleaving of two claims of one code, the 150 s TTL, the
// key separation by factor, and portfolio_api's grants for it.
import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { migrate, MIGRATOR_ROLE } from "#api/adapters/db/migrator.js";
import {
  API_ROLE,
  createTestDatabase,
  migrationsWith,
  query,
  removeDir,
  type TestDatabase,
} from "#api/adapters/db/test-harness.js";
import {
  CLAIM_TTL_SECONDS,
  claimTotpCode,
  codeMac,
  deriveClaimKey,
} from "./totp-claim.js";

const KEY = deriveClaimKey("s".repeat(32));
const USER = "user-1";
const FACTOR = "factor-1";
const CODE = "123456";

let db: TestDatabase;
let dir: string;
let api: Kysely<unknown>;

beforeAll(async () => {
  db = await createTestDatabase();
  dir = await migrationsWith();
  await migrate({
    connection: db.as(MIGRATOR_ROLE),
    migrationsDir: dir,
    lockTimeout: "5s",
    statementTimeout: "30s",
  });
  await query(
    db.admin(),
    `INSERT INTO "user" (id, name, email, "emailVerified")
       VALUES ('${USER}', 'Owner', 'o@example.org', true);
     INSERT INTO "twoFactor" (id, secret, "backupCodes", "userId")
       VALUES ('${FACTOR}', 's', 'b', '${USER}'), ('factor-2', 's', 'b', '${USER}');`,
  );
  api = new Kysely({
    dialect: new PostgresDialect({ pool: new pg.Pool(db.as(API_ROLE)) }),
  });
});

afterAll(async () => {
  await api?.destroy();
  await db?.drop();
  if (dir) await removeDir(dir);
});

beforeEach(async () => {
  // A test may delete factor-2 (the cascade test): restore it.
  await query(
    db.admin(),
    `DELETE FROM totp_claim;
     INSERT INTO "twoFactor" (id, secret, "backupCodes", "userId")
       VALUES ('factor-2', 's', 'b', '${USER}') ON CONFLICT (id) DO NOTHING;`,
  );
});

const claim = (code = CODE, twoFactorId = FACTOR) =>
  claimTotpCode(api, KEY, { userId: USER, twoFactorId, code });

/** The claim statement on a dedicated client, inside an open transaction. */
async function claimInTransaction(client: pg.Client): Promise<number> {
  const result = await client.query(
    `INSERT INTO totp_claim (user_id, two_factor_id, code_mac)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, two_factor_id, code_mac) DO UPDATE
       SET claimed_at = now()
       WHERE totp_claim.claimed_at < now() - make_interval(secs => $4)
     RETURNING 1`,
    [USER, FACTOR, codeMac(KEY, CODE), CLAIM_TTL_SECONDS],
  );
  return result.rowCount ?? 0;
}

async function waitsOnLock(count: number): Promise<void> {
  const deadline = Date.now() + 5_000;
  for (;;) {
    const { rows } = await query<{ n: number }>(
      db.admin(),
      `SELECT count(*)::int AS n FROM pg_stat_activity
        WHERE datname = current_database() AND usename = $1
          AND wait_event_type = 'Lock'`,
      [API_ROLE],
    );
    if (rows[0].n >= count) return;
    if (Date.now() > deadline) throw new Error("no claim waited");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe("the claim statement", () => {
  it("claims a code once; a second claim of it is refused", async () => {
    expect(await claim()).toBe(true);
    expect(await claim()).toBe(false);
    expect(await claim()).toBe(false);
  });

  it("is keyed by factor and code: another factor or another code claims anew", async () => {
    expect(await claim()).toBe(true);
    expect(await claim("654321")).toBe(true);
    expect(await claim(CODE, "factor-2")).toBe(true);
  });

  it("deterministic interleaving: the second claim waits on the first's uncommitted row and loses after its commit", async () => {
    const first = new pg.Client(db.as(API_ROLE));
    const second = new pg.Client(db.as(API_ROLE));
    await first.connect();
    await second.connect();
    try {
      await first.query("BEGIN");
      expect(await claimInTransaction(first)).toBe(1);
      const waiting = claimInTransaction(second);
      await waitsOnLock(1);
      await first.query("COMMIT");
      expect(await waiting).toBe(0);
    } finally {
      await first.end();
      await second.end();
    }
  });

  it("if the first claimant rolls back, the waiting one wins", async () => {
    const first = new pg.Client(db.as(API_ROLE));
    const second = new pg.Client(db.as(API_ROLE));
    await first.connect();
    await second.connect();
    try {
      await first.query("BEGIN");
      expect(await claimInTransaction(first)).toBe(1);
      const waiting = claimInTransaction(second);
      await waitsOnLock(1);
      await first.query("ROLLBACK");
      expect(await waiting).toBe(1);
    } finally {
      await first.end();
      await second.end();
    }
  });

  it(`holds for ${CLAIM_TTL_SECONDS} s: refused just inside, taken over just outside`, async () => {
    expect(await claim()).toBe(true);
    await query(
      db.admin(),
      `UPDATE totp_claim SET claimed_at = now() - make_interval(secs => $1)`,
      [CLAIM_TTL_SECONDS - 5],
    );
    expect(await claim()).toBe(false);
    await query(
      db.admin(),
      `UPDATE totp_claim SET claimed_at = now() - make_interval(secs => $1)`,
      [CLAIM_TTL_SECONDS + 1],
    );
    expect(await claim()).toBe(true);
    // The takeover re-arms the claim.
    expect(await claim()).toBe(false);
    const { rows } = await query<{ n: number }>(
      db.admin(),
      "SELECT count(*)::int AS n FROM totp_claim",
    );
    expect(rows[0].n).toBe(1);
  });

  it("stores a 32-byte keyed digest, never the code", async () => {
    await claim();
    const { rows } = await query<{ mac: Buffer }>(
      db.admin(),
      "SELECT code_mac AS mac FROM totp_claim",
    );
    expect(rows[0].mac.equals(codeMac(KEY, CODE))).toBe(true);
    expect(rows[0].mac.toString("latin1")).not.toContain(CODE);
  });

  it("refuses a digest of the wrong size and cascades with the factor and the user", async () => {
    await expect(
      query(
        db.admin(),
        `INSERT INTO totp_claim (user_id, two_factor_id, code_mac) VALUES ($1, $2, $3)`,
        [USER, FACTOR, Buffer.alloc(31)],
      ),
    ).rejects.toMatchObject({ code: "23514" });
    await claim(CODE, "factor-2");
    await query(db.admin(), `DELETE FROM "twoFactor" WHERE id = 'factor-2'`);
    const { rows } = await query<{ n: number }>(
      db.admin(),
      "SELECT count(*)::int AS n FROM totp_claim",
    );
    expect(rows[0].n).toBe(0);
  });

  it("purges the factor's expired claims on the next claim; keeps live ones and other factors'", async () => {
    expect(await claim()).toBe(true);
    expect(await claim("654321")).toBe(true);
    expect(await claim(CODE, "factor-2")).toBe(true);
    // CODE's claims expire, on both factors; 654321's stays live.
    await query(
      db.admin(),
      `UPDATE totp_claim SET claimed_at = now() - make_interval(secs => $1)
        WHERE code_mac = $2`,
      [CLAIM_TTL_SECONDS + 1, codeMac(KEY, CODE)],
    );
    expect(await claim("111111")).toBe(true);
    const { rows } = await query<{ factor: string; mac: Buffer }>(
      db.admin(),
      "SELECT two_factor_id AS factor, code_mac AS mac FROM totp_claim ORDER BY 1",
    );
    const kept = rows.map(
      (row) =>
        `${row.factor} ${
          [CODE, "654321", "111111"].find((code) =>
            codeMac(KEY, code).equals(row.mac),
          ) ?? "?"
        }`,
    );
    expect(kept.sort()).toEqual([
      "factor-1 111111",
      "factor-1 654321",
      `factor-2 ${CODE}`,
    ]);
  });

  it("the purge function is portfolio_api's and portfolio_admin's only, and runs as its owner", async () => {
    const { rows } = await query<{
      api: boolean;
      admin: boolean;
      definer: boolean;
      owner: string;
      config: string[];
    }>(
      db.admin(),
      `SELECT has_function_privilege('portfolio_api', p.oid, 'EXECUTE') AS api,
              has_function_privilege('portfolio_admin', p.oid, 'EXECUTE') AS admin,
              p.prosecdef AS definer, pg_get_userbyid(p.proowner) AS owner,
              p.proconfig AS config
         FROM pg_proc p WHERE p.proname = 'purge_expired_totp_claims'`,
    );
    expect(rows).toEqual([
      {
        api: true,
        admin: true,
        definer: true,
        owner: MIGRATOR_ROLE,
        config: ["search_path=pg_catalog, public"],
      },
    ]);
    const { rows: acl } = await query<{ public: boolean }>(
      db.admin(),
      `SELECT EXISTS (
         SELECT FROM pg_proc p, aclexplode(p.proacl) a
          WHERE p.proname = 'purge_expired_totp_claims' AND a.grantee = 0
       ) AS public`,
    );
    expect(acl).toEqual([{ public: false }]);
  });

  it("portfolio_api cannot delete a claim (no release path)", async () => {
    await claim();
    await expect(
      query(db.as(API_ROLE), "DELETE FROM totp_claim"),
    ).rejects.toMatchObject({ code: "42501" });
  });
});
