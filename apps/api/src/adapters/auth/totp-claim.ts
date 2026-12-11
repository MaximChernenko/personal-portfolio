// TOTP replay guard (story 7.1, AD-14, Owner Decision 1). Better Auth 1.7.29
// keeps no replay memory: `createOTP().verify` accepts steps T-1..T+1 of a
// 30 s period, so one code verifies for 90 s of the verifying server's clock.
// Before the framework verifies a code, the before-hook claims it here with
// one autocommitted statement keyed by (user, factor, keyed digest of the
// code). The claim is held for 150 s, longer than any acceptance window plus
// the request latency and the clock offsets between API instances; both
// claims of a code are timed by the one database clock. There is no release
// path: a failed, crashed or interrupted request leaves its claim burned.
//
// No raw code is stored: the digest is HMAC-SHA256 under a key derived with
// HKDF-SHA256 from the auth secret (info `portfolio/totp-claim/v1`), once at
// startup, never stored, and independent of Better Auth's own derived keys.
// Rotating the auth secret only invalidates claims younger than 150 s, which
// then refuse, never accept.
import { createHmac, hkdfSync } from "node:crypto";
import { sql, type Kysely } from "kysely";

/** How long a claim blocks its code, in seconds (Design Notes: TTL 150 s). */
export const CLAIM_TTL_SECONDS = 150;

/** HKDF `info` of the claim key; a new version would be a new key. */
export const CLAIM_KEY_INFO = "portfolio/totp-claim/v1";

const KEY_BYTES = 32;

/** The HMAC key for code digests, derived from the auth secret. */
export function deriveClaimKey(secret: string): Buffer {
  return Buffer.from(
    hkdfSync(
      "sha256",
      Buffer.from(secret, "utf8"),
      Buffer.alloc(0),
      CLAIM_KEY_INFO,
      KEY_BYTES,
    ),
  );
}

/** The keyed digest of a code: HMAC-SHA256 under the claim key. */
export function codeMac(key: Buffer, code: string): Buffer {
  return createHmac("sha256", key).update(code, "utf8").digest();
}

export interface TotpClaim {
  readonly userId: string;
  readonly twoFactorId: string;
  readonly code: string;
}

/**
 * Claims a code for (user, factor). True for exactly one claimant while the
 * claim is younger than CLAIM_TTL_SECONDS: a concurrent insert waits on the
 * first one's index entry and then takes the conflict path, whose WHERE sees
 * the fresh claim. A claim older than the TTL is taken over in place.
 */
export async function claimTotpCode(
  db: Kysely<unknown>,
  key: Buffer,
  { userId, twoFactorId, code }: TotpClaim,
): Promise<boolean> {
  // Lazy cleanup, as its own autocommitted statement before the claim (not
  // a CTE of it): an expired claim can already be taken over, so deleting it
  // changes no outcome; a concurrent take-over of a row being purged inserts
  // anew once the delete commits, and the unique key still admits exactly one
  // winner.
  await sql`SELECT purge_expired_totp_claims(${userId}, ${twoFactorId})`.execute(
    db,
  );
  const { rows } = await sql<{ claimed: number }>`
    INSERT INTO totp_claim (user_id, two_factor_id, code_mac)
    VALUES (${userId}, ${twoFactorId}, ${codeMac(key, code)})
    ON CONFLICT (user_id, two_factor_id, code_mac) DO UPDATE
      SET claimed_at = now()
      WHERE totp_claim.claimed_at < now() - make_interval(secs => ${CLAIM_TTL_SECONDS})
    RETURNING 1 AS claimed
  `.execute(db);
  return rows.length === 1;
}
