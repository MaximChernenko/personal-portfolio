// The read-only export credential (story 9.6; AD-15, AD-22, Owner D1). One
// canonical credential: 32 cryptographically random bytes written as 64
// lowercase hexadecimal characters. The API holds only the SHA-256 digest of
// that 64-character text (`EXPORT_CREDENTIAL_SHA256`), never the credential.
//
// A request presents it in exactly one `Authorization` header whose whole
// value is `Bearer <credential>`. Node keeps only the first `authorization`
// line in `request.headers` and drops the rest, so the count comes from the
// raw header list. Nothing here reads cookies, the query string or any other
// header, and nothing here logs.
import { createHash, timingSafeEqual } from "node:crypto";

/** The length, in bytes, of a SHA-256 digest. */
export const DIGEST_BYTES = 32;

const DIGEST_HEX = /^[0-9a-f]{64}$/;
// Exact case, one space, exactly 64 lowercase hexadecimal characters and
// nothing else: a comma list, a second credential, another scheme or any
// inner whitespace fails.
const BEARER_VALUE = /^Bearer ([0-9a-f]{64})$/;

/**
 * The 32-byte digest from its configured form, 64 lowercase hexadecimal
 * characters; `undefined` for anything else (upper case included).
 */
export function parseDigest(value: unknown): Buffer | undefined {
  if (typeof value !== "string" || !DIGEST_HEX.test(value)) return undefined;
  return Buffer.from(value, "hex");
}

/**
 * The credential a request presents, from Node's raw header list
 * (`[name, value, name, value, …]`): the 64 hexadecimal characters of the
 * only `Authorization` header when its value is exactly `Bearer <credential>`;
 * `undefined` for no header, more than one, or any other value.
 */
export function presentedCredential(
  rawHeaders: readonly string[],
): string | undefined {
  let value: string | undefined;
  let count = 0;
  for (let index = 0; index + 1 < rawHeaders.length; index += 2) {
    if (rawHeaders[index].toLowerCase() !== "authorization") continue;
    count += 1;
    value = rawHeaders[index + 1];
  }
  if (count !== 1 || value === undefined) return undefined;
  return BEARER_VALUE.exec(value)?.[1];
}

/**
 * Whether `credential`'s SHA-256 digest equals `digest`. Both sides are
 * fixed-length 32-byte digests, compared with `timingSafeEqual`: the time
 * taken does not depend on where they differ. A digest of any other length
 * never matches.
 */
export function matches(credential: string, digest: Buffer): boolean {
  if (digest.length !== DIGEST_BYTES) return false;
  const presented = createHash("sha256").update(credential, "utf8").digest();
  return timingSafeEqual(presented, digest);
}
