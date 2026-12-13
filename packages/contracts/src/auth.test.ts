import { describe, expect, it } from "vitest";
import {
  backupCodeVerifyRequestSchema,
  CSRF_HEADER,
  sessionResponseSchema,
  signInRequestSchema,
  totpVerifyRequestSchema,
} from "./auth.js";

describe("auth request schemas (story 7.1)", () => {
  it("accept the documented shapes", () => {
    expect(
      signInRequestSchema.safeParse({ email: "o@example.org", password: "pw" })
        .success,
    ).toBe(true);
    expect(totpVerifyRequestSchema.safeParse({ code: "012345" }).success).toBe(
      true,
    );
    expect(
      backupCodeVerifyRequestSchema.safeParse({ code: "aB3dE-fG5hJ" }).success,
    ).toBe(true);
  });

  it.each([
    ["trustDevice", { code: "012345", trustDevice: true }],
    ["trustDevice false", { code: "012345", trustDevice: false }],
    ["an unknown member", { code: "012345", x: 1 }],
    ["5 digits", { code: "01234" }],
    ["7 digits", { code: "0123456" }],
    ["a number", { code: 123456 }],
    ["letters", { code: "abcdef" }],
  ])("verify-totp refuses %s", (_name, body) => {
    expect(totpVerifyRequestSchema.safeParse(body).success).toBe(false);
  });

  it.each([
    ["trustDevice", { code: "aB3dE-fG5hJ", trustDevice: true }],
    ["disableSession", { code: "aB3dE-fG5hJ", disableSession: true }],
    ["no dash", { code: "aB3dEfG5hJ" }],
    ["a TOTP code", { code: "012345" }],
  ])("verify-backup-code refuses %s", (_name, body) => {
    expect(backupCodeVerifyRequestSchema.safeParse(body).success).toBe(false);
  });

  it.each([
    ["rememberMe", { rememberMe: false }],
    ["callbackURL", { callbackURL: "https://evil.example" }],
    ["an empty password", { password: "" }],
    ["an overlong password", { password: "x".repeat(257) }],
    ["an overlong email", { email: `${"x".repeat(250)}@x.io` }],
  ])("sign-in refuses %s", (_name, override) => {
    expect(
      signInRequestSchema.safeParse({
        email: "o@example.org",
        password: "pw",
        ...override,
      }).success,
    ).toBe(false);
  });
});

describe("sessionResponseSchema", () => {
  it("is null or the fixed projection, nothing more", () => {
    expect(sessionResponseSchema.safeParse(null).success).toBe(true);
    const session = {
      session: { expiresAt: "2026-12-11T12:00:00.000Z" },
      user: { name: "Owner", email: "o@example.org" },
    };
    expect(sessionResponseSchema.safeParse(session).success).toBe(true);
    for (const extra of [
      { session: { ...session.session, token: "t" } },
      { user: { ...session.user, id: "u" } },
      { token: "t" },
    ]) {
      expect(
        sessionResponseSchema.safeParse({ ...session, ...extra }).success,
      ).toBe(false);
    }
  });
});

describe("CSRF_HEADER (story 7.4)", () => {
  it("is a fixed, lowercase custom header with a fixed value", () => {
    expect(CSRF_HEADER).toEqual({ name: "x-portfolio-csrf", value: "1" });
  });
});
