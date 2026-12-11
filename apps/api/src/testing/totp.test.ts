// The test-only TOTP helper against RFC 6238's SHA-1 test vectors (truncated
// to the 6 digits Better Auth uses) and RFC 4648's base32 vectors.
import { describe, expect, it } from "vitest";
import { base32Decode, secretFromUri, totpCode } from "./totp.js";

const RFC_SECRET = Buffer.from("12345678901234567890", "ascii");

describe("totpCode", () => {
  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
    [20000000000, "353130"],
  ])("RFC 6238 at T=%i s: %s", (seconds, code) => {
    expect(totpCode(RFC_SECRET, Math.floor(seconds / 30))).toBe(code);
  });
});

describe("base32", () => {
  it.each([
    ["MY", "f"],
    ["MZXQ", "fo"],
    ["MZXW6", "foo"],
    ["MZXW6YQ=", "foob"],
    ["MZXW6YTB", "fooba"],
    ["mzxw6ytboi======", "foobar"],
  ])("%s decodes to %s", (text, plain) => {
    expect(base32Decode(text).toString("ascii")).toBe(plain);
  });

  it("reads the secret of an otpauth URI", () => {
    expect(
      secretFromUri(
        "otpauth://totp/Portfolio%20CMS:o%40example.org?secret=MZXW6YTBOI&issuer=Portfolio+CMS",
      ).toString("ascii"),
    ).toBe("foobar");
    expect(() => secretFromUri("https://example.org/?secret=MZXW6")).toThrow();
  });
});
