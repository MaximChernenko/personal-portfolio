// Test-only RFC 6238 TOTP (story 7.1), with node:crypto only: the codes an
// authenticator app would show for an `otpauth://` URI the admin CLI prints.
// HMAC-SHA1, 6 digits, 30 s steps (Better Auth's defaults at 1.7.29).
import { createHmac } from "node:crypto";

export const TOTP_PERIOD_MS = 30_000;
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** RFC 4648 base32, unpadded or padded, case-insensitive. */
export function base32Decode(text: string): Buffer {
  const clean = text.replace(/=+$/, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index === -1) throw new Error("not base32");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** The shared secret of an `otpauth://totp/…?secret=…` URI. */
export function secretFromUri(uri: string): Buffer {
  const url = new URL(uri);
  if (url.protocol !== "otpauth:") throw new Error("not an otpauth URI");
  const secret = url.searchParams.get("secret");
  if (!secret) throw new Error("the URI carries no secret");
  return base32Decode(secret);
}

/** The time step a moment falls in. */
export function stepAt(at: number = Date.now()): number {
  return Math.floor(at / TOTP_PERIOD_MS);
}

/** The 6-digit code of a time step (RFC 4226 dynamic truncation). */
export function totpCode(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", secret).update(counter).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const binary = mac.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1_000_000).padStart(6, "0");
}

/** The code of the current step shifted by `offset` steps. */
export function codeFromUri(uri: string, offset = 0): string {
  return totpCode(secretFromUri(uri), stepAt() + offset);
}
