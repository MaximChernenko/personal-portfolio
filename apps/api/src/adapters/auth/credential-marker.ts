// The credential marker (story 7.1): closes the race between a sign-in in
// flight and an admin CLI revocation without any timing assumption.
//
// The marker is the Owner's `"user"."updatedAt"`. portfolio_api never updates
// "user", so only the admin CLI changes it: every CLI revocation runs as ONE
// transaction that takes the exclusive advisory lock CREDENTIAL_LOCK_KEY,
// advances the marker, deletes the Owner's pending sign-in challenges and
// deletes their sessions (stamps cascade), then commits (owner-admin.ts,
// revokeAll).
//
// A sign-in records the marker before it does its work (the sign-in route
// before the password check; the before-hook for a verification) and checks
// it after (the sign-in route once the challenge exists; the after-hook once
// the stamp exists) with `wait`: it first takes the shared lock in its own
// statement, which waits for a revocation in progress, then reads the marker
// in a new statement. Why that is sound, for a revocation R:
// - a post-check that starts after R holds the lock waits for R's commit and
//   reads R's marker: it differs from the recorded one, so the challenge or
//   session is refused (and deleted);
// - a post-check that finishes before R takes the lock finished after its
//   challenge, session or stamp was committed, so R's deletes, which run
//   later in R, remove them.
// So no challenge, session or stamp created against credentials older than
// R outlives R.
import { sql, type Kysely } from "kysely";

/** The advisory lock (one bigint key) that orders revocations and post-checks. */
export const CREDENTIAL_LOCK_KEY = 7_101_000_001;

export interface CredentialMarker {
  readonly userId: string;
  /** `"user"."updatedAt"` at full precision, as text. */
  readonly marker: string;
}

/**
 * The Owner's marker (or that of `userId`); `undefined` when no such user
 * exists. With `wait`, first waits for any revocation in progress.
 */
export async function readMarker(
  db: Kysely<unknown>,
  { userId, wait = false }: { userId?: string; wait?: boolean } = {},
): Promise<CredentialMarker | undefined> {
  if (wait) {
    // Its own autocommitted statement: the shared lock is released at once,
    // after any exclusive holder has committed.
    await sql`SELECT pg_advisory_xact_lock_shared(${CREDENTIAL_LOCK_KEY})`.execute(
      db,
    );
  }
  const { rows } = await sql<CredentialMarker>`
    SELECT id AS "userId", "updatedAt"::text AS marker FROM "user"
     WHERE ${userId === undefined ? sql`true` : sql`id = ${userId}`}
  `.execute(db);
  return rows.length === 1 ? rows[0] : undefined;
}

/** Whether two markers name the same user at the same credential state. */
export function sameMarker(
  a: CredentialMarker | undefined,
  b: CredentialMarker | undefined,
): boolean {
  return (
    a !== undefined &&
    b !== undefined &&
    a.userId === b.userId &&
    a.marker === b.marker
  );
}

/**
 * The revocation, inside the caller's transaction: takes the exclusive lock,
 * advances the marker (strictly, whatever the clock does), deletes the
 * user's pending sign-in challenges (`2fa-<random>`, value = the user id)
 * with their `2fa-attempts-<identifier>` counters, and deletes the user's
 * sessions (stamps cascade).
 */
export async function revokeCredentials(
  trx: Kysely<unknown>,
  userId: string,
): Promise<void> {
  await sql`SELECT pg_advisory_xact_lock(${CREDENTIAL_LOCK_KEY})`.execute(trx);
  await sql`
    UPDATE "user"
       SET "updatedAt" = greatest(clock_timestamp(),
                                  "updatedAt" + interval '1 microsecond')
     WHERE id = ${userId}
  `.execute(trx);
  await sql`
    WITH challenge AS (
      SELECT identifier FROM verification
       WHERE identifier LIKE '2fa-%'
         AND identifier NOT LIKE '2fa-attempts-%'
         AND value = ${userId}
    )
    DELETE FROM verification
     WHERE identifier IN (SELECT identifier FROM challenge)
        OR identifier IN (SELECT '2fa-attempts-' || identifier FROM challenge)
  `.execute(trx);
  await sql`DELETE FROM "session" WHERE "userId" = ${userId}`.execute(trx);
}
