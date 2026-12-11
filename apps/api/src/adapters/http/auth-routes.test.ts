// The auth mount's fixed parts (story 7.1): the five routes, the forwarded
// header allowlist and the error mapping.
import { describe, expect, it } from "vitest";
import { CLIENT_IP_HEADER } from "#api/adapters/auth/auth.js";
import {
  AUTH_ROUTES,
  authProblemCode,
  FORWARDED_HEADERS,
} from "./auth-routes.js";

describe("the auth mount", () => {
  it("serves exactly the five endpoints", () => {
    expect(AUTH_ROUTES.map(({ method, path }) => `${method} ${path}`)).toEqual([
      "POST /sign-in/email",
      "POST /two-factor/verify-totp",
      "POST /two-factor/verify-backup-code",
      "POST /sign-out",
      "GET /get-session",
    ]);
  });

  it("forwards no credential, address or proxy header", () => {
    const forwarded: readonly string[] = FORWARDED_HEADERS;
    for (const header of [
      "cookie",
      "authorization",
      "x-forwarded-for",
      "x-real-ip",
      "forwarded",
      "host",
      CLIENT_IP_HEADER,
    ]) {
      expect(forwarded).not.toContain(header);
    }
  });

  it.each([
    [400, "unauthenticated"],
    [401, "unauthenticated"],
    [403, "forbidden"],
    [404, "not_found"],
    [409, "conflict"],
    [429, "rate_limited"],
    [405, "internal_error"],
    [500, "internal_error"],
    [503, "internal_error"],
  ])("maps a framework %i to %s", (status, code) => {
    expect(authProblemCode(status)).toBe(code);
  });
});
