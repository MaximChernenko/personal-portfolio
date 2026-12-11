// The replay guard's key and digest (story 7.1, Design Notes "Key
// separation"): HKDF-SHA256 from the auth secret with its own `info`, and
// HMAC-SHA256 of the code under that key.
import { createHmac, hkdfSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  CLAIM_KEY_INFO,
  CLAIM_TTL_SECONDS,
  codeMac,
  deriveClaimKey,
} from "./totp-claim.js";

const SECRET = "a".repeat(32);

describe("deriveClaimKey", () => {
  it("is HKDF-SHA256 of the secret, empty salt, info portfolio/totp-claim/v1, 32 bytes", () => {
    expect(CLAIM_KEY_INFO).toBe("portfolio/totp-claim/v1");
    const expected = Buffer.from(
      hkdfSync("sha256", SECRET, Buffer.alloc(0), CLAIM_KEY_INFO, 32),
    );
    const key = deriveClaimKey(SECRET);
    expect(key).toHaveLength(32);
    expect(key.equals(expected)).toBe(true);
  });

  it("is deterministic per secret and differs between secrets", () => {
    expect(deriveClaimKey(SECRET).equals(deriveClaimKey(SECRET))).toBe(true);
    expect(deriveClaimKey(SECRET).equals(deriveClaimKey("b".repeat(32)))).toBe(
      false,
    );
  });

  it("is neither the secret nor a key under another info", () => {
    const key = deriveClaimKey(SECRET);
    expect(key.toString("utf8")).not.toContain(SECRET);
    const other = Buffer.from(
      hkdfSync("sha256", SECRET, Buffer.alloc(0), "better-auth", 32),
    );
    expect(key.equals(other)).toBe(false);
  });
});

describe("codeMac", () => {
  it("is HMAC-SHA256 of the code under the key", () => {
    const key = deriveClaimKey(SECRET);
    const expected = createHmac("sha256", key).update("123456").digest();
    expect(codeMac(key, "123456").equals(expected)).toBe(true);
    expect(codeMac(key, "123456")).toHaveLength(32);
  });

  it("differs per code and per key", () => {
    const key = deriveClaimKey(SECRET);
    expect(codeMac(key, "123456").equals(codeMac(key, "123457"))).toBe(false);
    expect(
      codeMac(key, "123456").equals(
        codeMac(deriveClaimKey("b".repeat(32)), "123456"),
      ),
    ).toBe(false);
  });
});

it("the claim is held 150 s: the ±1-step window (90 s) plus 60 s of margin", () => {
  expect(CLAIM_TTL_SECONDS).toBe(150);
});
