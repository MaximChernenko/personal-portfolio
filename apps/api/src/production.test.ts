// Production wiring (story 5.1, AC4): health answers status only, and with
// the database unreachable (port 9 refuses), so it never needs it.
// DATABASE_URL is checked at startup and never printed.
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RoutePolicyError } from "#api/adapters/http/policies.js";
import {
  buildProductionApp,
  ConfigurationError,
  startupFailureLine,
} from "./production.js";

const UNREACHABLE = "postgres://probe@127.0.0.1:9/probe";
const silent = { write: () => undefined };

afterEach(() => {
  vi.restoreAllMocks();
});

describe("health with the database unreachable (AC4)", () => {
  it.each(["GET", "HEAD"] as const)("%s /api/health", async (method) => {
    // Every pool, the production app's own included.
    const connect = vi.spyOn(pg.Pool.prototype, "connect");
    const app = await buildProductionApp({
      env: { DATABASE_URL: UNREACHABLE },
      logStream: silent,
    });
    const response = await app.inject({ method, url: "/api/health" });
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.body).toBe(method === "GET" ? '{"status":"ok"}' : "");
    expect(connect).not.toHaveBeenCalled();
    await app.close();
  });
});

describe("DATABASE_URL", () => {
  const PLANTED = `planted-${randomUUID()}`;
  it.each([
    ["unset", {}, "DATABASE_URL is not set."],
    ["empty", { DATABASE_URL: "" }, "DATABASE_URL is not set."],
    [
      "not a URL",
      { DATABASE_URL: `not a url ${PLANTED}` },
      "DATABASE_URL must be a postgres:// or postgresql:// URL.",
    ],
    [
      "no scheme separator",
      { DATABASE_URL: `postgres:${PLANTED}` },
      "DATABASE_URL must be a postgres:// or postgresql:// URL.",
    ],
    [
      "another scheme",
      { DATABASE_URL: `mysql://user:${PLANTED}@db/app` },
      "DATABASE_URL must be a postgres:// or postgresql:// URL.",
    ],
    [
      "http",
      { DATABASE_URL: `http://user:${PLANTED}@db/app` },
      "DATABASE_URL must be a postgres:// or postgresql:// URL.",
    ],
  ])(
    "%s fails startup naming the variable only",
    async (_name, env, message) => {
      const error = await buildProductionApp({ env, logStream: silent }).then(
        () => new Error("expected startup to fail"),
        (failure: unknown) => failure,
      );
      expect(error).toBeInstanceOf(ConfigurationError);
      expect((error as Error).message).toBe(message);
      expect(startupFailureLine(error)).toBe(JSON.stringify({ msg: message }));
      expect(JSON.stringify(error)).not.toContain(PLANTED);
      expect((error as Error).cause).toBeUndefined();
    },
  );

  it.each([
    "postgres://u@h/db",
    "postgresql://u@h:5432/db",
    "POSTGRES://u@h/db",
    // pg accepts these; `new URL()` rejects them.
    "postgres://u:p%ss word@h/db",
    "postgresql://u@/db?host=/run/postgresql",
  ])("%s is accepted", async (url) => {
    const app = await buildProductionApp({
      env: { DATABASE_URL: url },
      logStream: silent,
    });
    await app.close();
  });
});

describe("startupFailureLine", () => {
  it("prints the message of our own startup errors", () => {
    const error = new RoutePolicyError("GET /x", "declares no policy");
    expect(JSON.parse(startupFailureLine(error))).toEqual({
      msg: error.message,
    });
  });

  it("reduces any other error to the logging contract's fields", () => {
    const error = Object.assign(
      new Error("listen EADDRINUSE postgres://u:secret@h/db"),
      { code: "EADDRINUSE", address: "secret" },
    );
    const line = startupFailureLine(error);
    expect(JSON.parse(line)).toMatchObject({
      msg: "startup failed",
      err: { type: "Error", code: "EADDRINUSE" },
    });
    expect(line).not.toContain("secret");
  });
});
