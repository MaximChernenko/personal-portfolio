import {
  CSRF_HEADER,
  sessionResponseSchema,
  signOutResponseSchema,
} from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import { apiRequest, requestHeaders, retryAfterSeconds } from "./api";

const problem = (status: number, code: string) =>
  JSON.stringify({ title: "x", status, code });

/** A fake fetch answering once, recording what it was asked. */
function fakeFetch(
  status: number,
  body: string,
  headers: Record<string, string> = {},
) {
  const calls: { url: string; init: RequestInit }[] = [];
  const impl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(status === 204 ? null : body, { status, headers });
  }) as unknown as typeof fetch;
  return { impl, calls };
}

describe("requestHeaders", () => {
  it("carries the CSRF header on anything but GET, bodyless or not", () => {
    expect(requestHeaders("GET", false)).toEqual({});
    expect(requestHeaders("POST", false)).toEqual({
      [CSRF_HEADER.name]: CSRF_HEADER.value,
    });
    expect(requestHeaders("POST", true)).toEqual({
      [CSRF_HEADER.name]: CSRF_HEADER.value,
      "content-type": "application/json",
    });
  });
});

describe("retryAfterSeconds", () => {
  it("reads positive whole seconds only", () => {
    expect(retryAfterSeconds("7")).toBe(7);
    expect(retryAfterSeconds(" 900 ")).toBe(900);
    for (const value of [null, "", "0", "-1", "1.5", "soon", "Wed, 21 Oct"]) {
      expect(retryAfterSeconds(value), String(value)).toBeNull();
    }
  });
});

describe("apiRequest", () => {
  const signOut = {
    method: "POST",
    path: "/api/auth/sign-out",
    schema: signOutResponseSchema,
  } as const;

  it("sends a same-origin, uncached request with the CSRF header and no body", async () => {
    const { impl, calls } = fakeFetch(200, '{"signedOut":true}');
    expect(await apiRequest(signOut, impl)).toEqual({
      kind: "ok",
      data: { signedOut: true },
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("/api/auth/sign-out");
    expect(calls[0].init).toMatchObject({ method: "POST", cache: "no-store" });
    expect(calls[0].init.body).toBeUndefined();
    expect(calls[0].init.credentials).toBeUndefined();
    expect(calls[0].init.headers).toEqual({
      [CSRF_HEADER.name]: CSRF_HEADER.value,
    });
  });

  it("validates a 2xx body: anything else is unavailable", async () => {
    const session = {
      method: "GET",
      path: "/api/auth/get-session",
      schema: sessionResponseSchema,
    } as const;
    expect(await apiRequest(session, fakeFetch(200, "null").impl)).toEqual({
      kind: "ok",
      data: null,
    });
    for (const body of ['{"session":1}', "not json", ""]) {
      expect(
        await apiRequest(session, fakeFetch(200, body).impl),
        body,
      ).toEqual({ kind: "unavailable" });
    }
  });

  it("reports a 401 problem as unauthenticated, never acting on it", async () => {
    for (const code of ["unauthenticated", "session_expired"]) {
      expect(
        await apiRequest(signOut, fakeFetch(401, problem(401, code)).impl),
      ).toEqual({ kind: "unauthenticated" });
    }
  });

  it("reports a 429 with its Retry-After, or none", async () => {
    const limited = problem(429, "rate_limited");
    expect(
      await apiRequest(
        signOut,
        fakeFetch(429, limited, { "retry-after": "42" }).impl,
      ),
    ).toEqual({ kind: "rate_limited", retryAfter: 42 });
    expect(await apiRequest(signOut, fakeFetch(429, limited).impl)).toEqual({
      kind: "rate_limited",
      retryAfter: null,
    });
  });

  it("is unavailable for a failed fetch, a 5xx, a 403 or a mismatched problem", async () => {
    const rejecting = (async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    expect(await apiRequest(signOut, rejecting)).toEqual({
      kind: "unavailable",
    });
    for (const [status, body] of [
      [500, problem(500, "internal_error")],
      [503, "<html>"],
      [403, problem(403, "forbidden")],
      [401, "not a problem"],
      [401, problem(429, "rate_limited")],
      [429, problem(401, "unauthenticated")],
    ] as const) {
      expect(
        await apiRequest(signOut, fakeFetch(status, body).impl),
        `${status} ${body}`,
      ).toEqual({ kind: "unavailable" });
    }
  });
});
