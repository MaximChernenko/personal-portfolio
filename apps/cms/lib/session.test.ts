import { CSRF_HEADER } from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import { readSession, requestSignOut } from "./session";

/** A fetch answering once, recording what it was asked. */
function answering(status: number, body: string) {
  const calls: { url: string; init: RequestInit }[] = [];
  const impl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(body, { status });
  }) as unknown as typeof fetch;
  return { impl, calls };
}

const rejected = (async () => {
  throw new TypeError("Failed to fetch");
}) as unknown as typeof fetch;

const problem = (status: number, code: string) =>
  JSON.stringify({ title: "x", status, code });

const SESSION = {
  session: { expiresAt: "2026-12-15T09:00:00.000Z" },
  user: { name: "Owner", email: "owner@example.org" },
};

describe("readSession", () => {
  it("is signed in with the session, marking a fresh sign-in", async () => {
    const { impl, calls } = answering(200, JSON.stringify(SESSION));
    expect(await readSession(true, impl)).toEqual({
      status: "signed-in",
      session: SESSION,
      justSignedIn: true,
    });
    expect(calls[0].url).toBe("/api/auth/get-session");
    expect(calls[0].init.method).toBe("GET");
  });

  it("is signed out for null", async () => {
    expect(await readSession(false, answering(200, "null").impl)).toEqual({
      status: "signed-out",
      cause: "initial",
    });
  });

  it("is unavailable for anything else", async () => {
    for (const impl of [
      answering(200, '{"session":1}').impl,
      answering(500, problem(500, "internal_error")).impl,
      answering(429, problem(429, "rate_limited")).impl,
      rejected,
    ]) {
      expect(await readSession(false, impl)).toEqual({ status: "unavailable" });
    }
  });
});

describe("requestSignOut", () => {
  it("ends the session on a 200, with the CSRF header and no body", async () => {
    const { impl, calls } = answering(200, '{"signedOut":true}');
    expect(await requestSignOut(impl)).toBe(true);
    expect(calls[0].url).toBe("/api/auth/sign-out");
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].init.body).toBeUndefined();
    expect(calls[0].init.headers).toEqual({
      [CSRF_HEADER.name]: CSRF_HEADER.value,
    });
  });

  it("ends it on a 401: the session had already ended", async () => {
    expect(
      await requestSignOut(
        answering(401, problem(401, "unauthenticated")).impl,
      ),
    ).toBe(true);
  });

  it("keeps the session on anything else", async () => {
    for (const impl of [
      answering(500, problem(500, "internal_error")).impl,
      answering(403, problem(403, "forbidden")).impl,
      answering(429, problem(429, "rate_limited")).impl,
      answering(200, "{}").impl,
      rejected,
    ]) {
      expect(await requestSignOut(impl)).toBe(false);
    }
  });
});
