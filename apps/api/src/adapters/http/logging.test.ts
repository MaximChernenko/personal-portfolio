// Logging contract (story 5.1, AC5): the redactor and the `err` allowlist as
// units, then end to end: requests planting sentinels in every channel the
// plan names, and every captured line must be JSON without any of them.
import { randomUUID } from "node:crypto";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { createDatabase } from "#api/adapters/db/client.js";
import { buildTestApp, THROWN_SENTINEL } from "#api/testing/test-app.js";
import {
  CENSOR,
  isSensitiveKey,
  ERROR_LOGGED,
  redactSensitive,
  routePattern,
  serializeError,
  serializeRequest,
  serializeResponse,
  withholdErrorMessage,
} from "./logging.js";

describe("isSensitiveKey", () => {
  it.each([
    "password",
    "newPassword",
    "passwd",
    "client_secret",
    "token",
    "refreshToken",
    "x-auth-token",
    "cookie",
    "Set-Cookie",
    "authorization",
    "Authorization",
    "totp",
    "totpCode",
    "otp",
    "otpCode",
    "email_otp",
    "OTP",
    "backupCodes",
    "backup_codes",
    "recoveryCode",
    "RECOVERY-CODES",
    "apiKey",
    "x-api-key",
    "credentials",
    "privateKey",
    "session",
    "sessionId",
    "jwt",
    "bearer",
    "connectionString",
    "databaseUrl",
    "DATABASE_URL",
  ])("%s is sensitive", (key) => {
    expect(isSensitiveKey(key)).toBe(true);
  });

  // Story 9.12: the GitHub dispatch token and the Access service token, as
  // request headers and as configuration names.
  it.each([
    "authorization",
    "cf-access-client-secret",
    "cf-access-client-id",
    "CF-Access-Client-Id",
    "GITHUB_DISPATCH_TOKEN",
    "SITE_ACCESS_CLIENT_ID",
    "SITE_ACCESS_CLIENT_SECRET",
    "siteAccessClientId",
  ])("%s (story 9.12) is sensitive", (key) => {
    expect(isSensitiveKey(key)).toBe(true);
  });

  it.each([
    "id",
    "method",
    "route",
    "statusCode",
    "footprint",
    "label",
    "author",
    "passage",
    "side",
    "reqId",
    // Story 9.12: the deploy-site dispatch fields logged by name.
    "dispatchAttempt",
    "dispatchOutcome",
    "upstreamStatus",
    "upstreamCause",
  ])("%s is not", (key) => {
    expect(isSensitiveKey(key)).toBe(false);
  });
});

describe("redactSensitive", () => {
  it("censors at any depth, through arrays, without mutating", () => {
    const input = {
      user: {
        name: "a",
        password: "p",
        profile: { backupCodes: ["c1", "c2"], nested: [{ token: "t" }] },
      },
      list: [{ authorization: "Bearer x" }, 1, "two"],
      cookie: "session=s",
    };
    const snapshot = structuredClone(input);
    expect(redactSensitive(input)).toEqual({
      user: {
        name: "a",
        password: CENSOR,
        profile: { backupCodes: CENSOR, nested: [{ token: CENSOR }] },
      },
      list: [{ authorization: CENSOR }, 1, "two"],
      cookie: CENSOR,
    });
    expect(input).toEqual(snapshot);
  });

  it("is cycle- and depth-safe", () => {
    const cyclic: Record<string, unknown> = { name: "loop" };
    cyclic.self = cyclic;
    let deep: Record<string, unknown> = { password: "p" };
    for (let i = 0; i < 50; i += 1) deep = { next: deep };
    const result = redactSensitive({ cyclic, deep });
    expect(result.cyclic).toEqual({ name: "loop", self: "[Circular]" });
    expect(JSON.stringify(result)).toContain("[Truncated]");
    expect(JSON.stringify(result)).not.toContain('"p"');
  });

  it("redacts what toJSON returns", () => {
    const result = redactSensitive({
      data: { toJSON: () => ({ password: "p", label: "ok" }) },
      when: new Date(0),
      broken: {
        toJSON: () => {
          throw new Error("p");
        },
      },
    });
    expect(result).toEqual({
      data: { password: CENSOR, label: "ok" },
      when: "1970-01-01T00:00:00.000Z",
      broken: "[Unserializable]",
    });
  });

  it("keeps the same object twice when it is shared, not cyclic", () => {
    const shared = { label: "x" };
    expect(redactSensitive({ a: shared, b: shared })).toEqual({
      a: { label: "x" },
      b: { label: "x" },
    });
  });

  it("leaves req, res and err to their serializers and allowlists nested errors", () => {
    const err = new Error("top secret");
    const result = redactSensitive({
      err,
      req: { headers: {} },
      detail: { cause: new Error("nested secret") },
    });
    expect(result.err).toBe(err);
    expect(JSON.stringify(result.detail)).not.toContain("secret");
    expect(result.detail).toMatchObject({ cause: { type: "Error" } });
  });
});

describe("serializeError", () => {
  const SENTINEL = "unit-sentinel-41b9";

  it("keeps type, a safe code and stack frames; drops the message and other properties", () => {
    class ProbeError extends Error {}
    const error = Object.assign(
      new ProbeError(`first ${SENTINEL}\n    at line ${SENTINEL}`, {
        cause: Object.assign(new TypeError(`cause ${SENTINEL}`), {
          code: "CAUSE_CODE",
          detail: SENTINEL,
        }),
      }),
      { code: "E_PROBE", detail: SENTINEL, password: SENTINEL },
    );
    const serialized = serializeError(error);
    expect(Object.keys(serialized).sort()).toEqual([
      "cause",
      "code",
      "stack",
      "type",
    ]);
    expect(serialized.type).toBe("ProbeError");
    expect(serialized.code).toBe("E_PROBE");
    expect(serialized.cause).toEqual({ type: "TypeError", code: "CAUSE_CODE" });
    expect(
      serialized.stack?.split("\n").every((line) => line.startsWith("at ")),
    ).toBe(true);
    expect(JSON.stringify(serialized)).not.toContain(SENTINEL);
  });

  it("drops a malformed code", () => {
    const error = Object.assign(new Error("x"), { code: `bad ${SENTINEL}` });
    expect(serializeError(error)).not.toHaveProperty("code");
    const long = Object.assign(new Error("x"), { code: "A".repeat(65) });
    expect(serializeError(long)).not.toHaveProperty("code");
  });

  it("drops a message line even when the message changed after capture", () => {
    const error = new Error("short");
    void error.stack;
    error.message = `now\n    at ${SENTINEL}`;
    expect(JSON.stringify(serializeError(error))).not.toContain(SENTINEL);
  });

  it("reduces a thrown non-Error to its type", () => {
    expect(serializeError(`thrown ${SENTINEL}`)).toEqual({ type: "string" });
    expect(serializeError({ message: SENTINEL })).toEqual({ type: "object" });
  });

  it("never throws", () => {
    const hostile = new Error("x");
    Object.defineProperty(hostile, "stack", {
      get() {
        throw new Error(SENTINEL);
      },
    });
    expect(serializeError(hostile)).toEqual({ type: "Error" });
  });
});

describe("withholdErrorMessage", () => {
  const error = new Error("secret message");

  it.each([
    ["an error without a message", [error], [error, ERROR_LOGGED]],
    ["err without a message", [{ err: error }], [{ err: error }, ERROR_LOGGED]],
    [
      "a non-Error err with a message property",
      [{ err: { message: "secret" } }],
      [{ err: { message: "secret" } }, ERROR_LOGGED],
    ],
    [
      "a message equal to the error's message",
      [{ err: error }, "secret message"],
      [{ err: error }, ERROR_LOGGED],
    ],
    [
      "its own constant message",
      [{ err: error }, "request failed"],
      [{ err: error }, "request failed"],
    ],
    ["no error at all", [{ a: 1 }], [{ a: 1 }]],
    ["a falsy err", [{ err: 0 }], [{ err: 0 }]],
  ])("%s", (_name, args, expected) => {
    expect(withholdErrorMessage(args)).toEqual(expected);
  });

  it("treats an error from another realm as an error", () => {
    const foreign: unknown = vm.runInNewContext('new Error("secret")');
    expect(foreign instanceof Error).toBe(false);
    expect(withholdErrorMessage([foreign])).toEqual([foreign, ERROR_LOGGED]);
    expect(serializeError(foreign)).toMatchObject({ type: "Error" });
    expect(JSON.stringify(serializeError(foreign))).not.toContain("secret");
    expect(
      JSON.stringify(redactSensitive({ detail: { foreign } })),
    ).not.toContain("secret");
  });
});

describe("serializeResponse", () => {
  it("keeps a numeric status code only", () => {
    expect(serializeResponse({ statusCode: 404, headers: {} })).toEqual({
      statusCode: 404,
    });
    expect(serializeResponse({ statusCode: { password: "p" } })).toEqual({});
  });
});

describe("serializeRequest", () => {
  it("logs id, method and the route pattern, or the path without its query", () => {
    expect(
      serializeRequest({
        id: "req-1",
        method: "GET",
        url: "/api/items/7?token=x",
        is404: false,
        routeOptions: { url: "/api/items/:id" },
        headers: { cookie: "c" },
      }),
    ).toEqual({ id: "req-1", method: "GET", route: "/api/items/:id" });
    expect(routePattern({ url: "/nope?token=x", is404: true })).toBe("/nope");
  });
});

describe("end to end: no planted value reaches a log line (AC5)", () => {
  it("every line is JSON and carries none of the sentinels", async () => {
    const sentinel = `log-sentinel-${randomUUID()}`;
    const lines: string[] = [];
    const database = createDatabase("postgres://probe@127.0.0.1:9/probe");
    const app = await buildTestApp({
      database,
      lookups: { count: 0 },
      logStream: { write: (line) => void lines.push(line) },
    });
    const credentials = {
      cookie: `session=${sentinel}`,
      authorization: `Bearer ${sentinel}`,
      "x-api-token": sentinel,
    };
    const json = { ...credentials, "content-type": "application/json" };
    const body = JSON.stringify({
      label: "ok",
      password: sentinel,
      token: sentinel,
      totp: sentinel,
      recoveryCode: sentinel,
      account: { backupCodes: [sentinel, sentinel] },
    });
    const requests = [
      { url: `/api/health?token=${sentinel}` },
      { url: `/api/nope/${"x"}?token=${sentinel}` },
      { url: `/%zz?token=${sentinel}` },
      { url: `/__test/owner/items/1?token=${sentinel}` },
      { method: "POST" as const, url: "/__test/owner/items", payload: body },
      {
        method: "POST" as const,
        url: "/__test/public/validate",
        payload: body,
      },
      {
        method: "POST" as const,
        url: `/__test/public/validate?password=${sentinel}`,
        payload: `{"password":"${sentinel}",`,
      },
      { url: `/__test/public/throw?token=${sentinel}` },
      { url: `/__test/child/plain/500?token=${sentinel}` },
      { url: `/__test/child/plain/403?token=${sentinel}` },
      { url: "/__test/public/items/1" },
    ];
    for (const request of requests) {
      await app.inject({ ...request, headers: json });
    }
    app.log.info(
      {
        user: { profile: { password: sentinel, recoveryCodes: [sentinel] } },
        session: { cookie: sentinel, authorization: `Bearer ${sentinel}` },
      },
      "ad hoc",
    );
    await app.close();
    if (process.env.PRINT_LOGS) console.log(lines.join(""));

    expect(lines.length).toBeGreaterThan(requests.length * 2);
    const output = lines.join("");
    for (const line of lines) {
      expect(() => JSON.parse(line)).not.toThrow();
    }
    expect(output).not.toContain(sentinel);
    expect(output).not.toContain(THROWN_SENTINEL);
    // The ad hoc line was written, redacted.
    const adHoc = lines
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .find((line) => line.msg === "ad hoc");
    expect(adHoc).toMatchObject({
      user: { profile: { password: CENSOR, recoveryCodes: CENSOR } },
      session: CENSOR,
    });
    // The thrown error was logged with its contract fields only.
    const failed = lines
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .find((line) => line.msg === "request failed");
    expect(failed).toMatchObject({
      err: { type: "Error", cause: { type: "Error", code: "PROBE_CAUSE" } },
    });
    // Its code carried the sentinel, so it is dropped.
    expect(failed?.err).not.toHaveProperty("code");
  });

  it("an error logged without a message gets a constant one, not err.message", async () => {
    const lines: string[] = [];
    const app = await buildTestApp({
      database: createDatabase("postgres://probe@127.0.0.1:9/probe"),
      lookups: { count: 0 },
      logStream: { write: (line) => void lines.push(line) },
    });
    app.log.warn(new Error("message-sentinel-a"));
    app.log.warn({ err: new Error("message-sentinel-b") });
    app.log.warn({ err: { message: "message-sentinel-c" } });
    app.log.warn(vm.runInNewContext('new Error("message-sentinel-d")'));
    const echoed = new Error("message-sentinel-e");
    app.log.error({ err: echoed }, echoed.message);
    app.log.child({ password: "binding-sentinel", reqId: "r" }).info("child");
    await app.close();
    expect(lines).toHaveLength(6);
    const output = lines.join("");
    expect(output).not.toContain("message-sentinel");
    expect(output).not.toContain("binding-sentinel");
    expect(output).toContain('"msg":"error logged"');
    expect(output).toContain('"reqId":"r"');
  });
});
