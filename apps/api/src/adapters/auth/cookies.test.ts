// Cookie allowlisting (story 7.1): only the named cookies, each present once.
import { describe, expect, it } from "vitest";
import { allowedCookieHeader, setCookieName } from "./cookies.js";

const SESSION = "better-auth.session_token";
const CHALLENGE = "better-auth.two_factor";

describe("allowedCookieHeader", () => {
  it("keeps only the allowed cookies, in their original form", () => {
    expect(
      allowedCookieHeader(
        `a=1; ${SESSION}=tok%2Esig; better-auth.trust_device=x; ${CHALLENGE}=c`,
        [SESSION],
      ),
    ).toBe(`${SESSION}=tok%2Esig`);
    expect(
      allowedCookieHeader(`${CHALLENGE}=c; ${SESSION}=s`, [SESSION, CHALLENGE]),
    ).toBe(`${SESSION}=s; ${CHALLENGE}=c`);
  });

  it("is undefined without an allowed cookie, or with none at all", () => {
    expect(allowedCookieHeader(undefined, [SESSION])).toBeUndefined();
    expect(allowedCookieHeader("", [SESSION])).toBeUndefined();
    expect(allowedCookieHeader("a=1; b=2", [SESSION])).toBeUndefined();
    expect(allowedCookieHeader(`${SESSION}=s`, [])).toBeUndefined();
  });

  it("drops a cookie that appears more than once", () => {
    expect(
      allowedCookieHeader(`${SESSION}=a; ${SESSION}=b`, [SESSION]),
    ).toBeUndefined();
    expect(
      allowedCookieHeader([`${SESSION}=a`, `${SESSION}=b`], [SESSION]),
    ).toBeUndefined();
  });

  it("matches names exactly: no prefix, case or partial match", () => {
    for (const header of [
      `__Secure-${SESSION}=s`,
      `${SESSION.toUpperCase()}=s`,
      `${SESSION}x=s`,
      `x${SESSION}=s`,
      SESSION,
    ]) {
      expect(allowedCookieHeader(header, [SESSION]), header).toBeUndefined();
    }
  });
});

describe("setCookieName", () => {
  it("reads the name of a Set-Cookie line", () => {
    expect(setCookieName(`${SESSION}=v; Path=/; HttpOnly`)).toBe(SESSION);
    expect(setCookieName(`${CHALLENGE}=; Max-Age=0`)).toBe(CHALLENGE);
    expect(setCookieName("odd")).toBe("odd");
  });
});
