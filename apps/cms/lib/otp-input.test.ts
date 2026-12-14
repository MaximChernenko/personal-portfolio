import { describe, expect, it } from "vitest";
import { CODE_INPUT, isWellFormedCode, normalizeCode } from "./otp-input";

describe("normalizeCode", () => {
  it("drops every space from a pasted code", () => {
    expect(normalizeCode("totp", " 123 456\n")).toBe("123456");
    expect(normalizeCode("backup", " abcde-fghij ")).toBe("abcde-fghij");
  });

  it("gives a 10-character backup code its hyphen", () => {
    expect(normalizeCode("backup", "abcdefghij")).toBe("abcde-fghij");
    expect(normalizeCode("backup", "abcde fghij")).toBe("abcde-fghij");
    // Only to backup codes, and only at exactly ten characters.
    expect(normalizeCode("totp", "1234567890")).toBe("1234567890");
    expect(normalizeCode("backup", "abcdefghi")).toBe("abcdefghi");
  });
});

describe("isWellFormedCode", () => {
  it("accepts the contracts' formats only", () => {
    expect(isWellFormedCode("totp", "012345")).toBe(true);
    for (const code of ["12345", "1234567", "12345a", "", "12 345"]) {
      expect(isWellFormedCode("totp", code), code).toBe(false);
    }
    expect(isWellFormedCode("backup", "AbCdE-12345")).toBe(true);
    for (const code of ["abcdefghij", "abcd-efghij", "abcde_fghij", ""]) {
      expect(isWellFormedCode("backup", code), code).toBe(false);
    }
  });
});

describe("CODE_INPUT", () => {
  it("uses one-time-code for the authenticator only", () => {
    expect(CODE_INPUT.totp.autoComplete).toBe("one-time-code");
    expect(CODE_INPUT.backup.autoComplete).toBe("off");
    expect(CODE_INPUT.totp.error).toBe("Enter the 6-digit code");
    expect(CODE_INPUT.backup.error).toBe(
      "Enter a backup code like abcde-fghij",
    );
  });
});
