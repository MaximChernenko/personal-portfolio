// Production wiring (story 5.1, AC4): health answers status only, and with
// the database unreachable (port 9 refuses), so it never needs it.
// DATABASE_URL, API_COMMIT_SHA and EXPORT_CREDENTIAL_SHA256 (story 9.6,
// criterion 12) are checked at startup and never printed.
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RoutePolicyError } from "#api/adapters/http/policies.js";
import {
  TEST_API_COMMIT,
  TEST_EXPORT_CREDENTIAL_SHA256,
  productionTestEnv,
} from "#api/testing/test-app.js";
import {
  buildProductionApp,
  ConfigurationError,
  startupFailureLine,
} from "./production.js";

const UNREACHABLE = "postgres://probe@127.0.0.1:9/probe";
const silent = { write: () => undefined };
const VALID = productionTestEnv(UNREACHABLE);

/** Builds with `env` and returns the startup error, checking it names no planted value. */
async function startupError(
  env: NodeJS.ProcessEnv,
  planted: readonly string[],
): Promise<unknown> {
  const pool = vi.spyOn(pg, "Pool");
  const error = await buildProductionApp({ env, logStream: silent }).then(
    async (app) => {
      await app.close();
      return new Error("expected startup to fail");
    },
    (failure: unknown) => failure,
  );
  expect(error).toBeInstanceOf(ConfigurationError);
  // Configuration is checked before the pool exists.
  expect(pool).not.toHaveBeenCalled();
  const printed = [
    (error as Error).message,
    JSON.stringify(error),
    startupFailureLine(error),
    String((error as Error).stack),
  ].join("\n");
  for (const value of planted) {
    if (value) expect(printed).not.toContain(value);
  }
  expect((error as Error).cause).toBeUndefined();
  return error;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("health with the database unreachable (AC4)", () => {
  it.each(["GET", "HEAD"] as const)("%s /api/health", async (method) => {
    // Every pool, the production app's own included.
    const connect = vi.spyOn(pg.Pool.prototype, "connect");
    const app = await buildProductionApp({
      env: VALID,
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
    ["unset", { DATABASE_URL: undefined }, "DATABASE_URL is not set."],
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
      const error = await startupError({ ...VALID, ...env }, [PLANTED]);
      expect((error as Error).message).toBe(message);
      expect(startupFailureLine(error)).toBe(JSON.stringify({ msg: message }));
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
      env: { ...VALID, DATABASE_URL: url },
      logStream: silent,
    });
    await app.close();
  });
});

describe("API_COMMIT_SHA and EXPORT_CREDENTIAL_SHA256 (criterion 12)", () => {
  const COMMIT = "API_COMMIT_SHA";
  const DIGEST = "EXPORT_CREDENTIAL_SHA256";
  const commitMessage = `${COMMIT} must be 40 lowercase hexadecimal characters.`;
  const digestMessage = `${DIGEST} must be 64 lowercase hexadecimal characters.`;
  const hex = (length: number) =>
    Array.from({ length }, (_, index) => "0123456789abcdef"[index % 16]).join(
      "",
    );

  it.each([
    [COMMIT, "unset", undefined, `${COMMIT} is not set.`],
    [COMMIT, "empty", "", `${COMMIT} is not set.`],
    [
      COMMIT,
      "upper case",
      TEST_API_COMMIT.toUpperCase().replace(/^./, "A"),
      commitMessage,
    ],
    [COMMIT, "39 characters", hex(39), commitMessage],
    [COMMIT, "41 characters", hex(41), commitMessage],
    [COMMIT, "not hexadecimal", `${hex(39)}g`, commitMessage],
    [COMMIT, "a short SHA", hex(7), commitMessage],
    [COMMIT, "surrounding whitespace", ` ${hex(40)} `, commitMessage],
    [COMMIT, "a trailing newline", `${hex(40)}\n`, commitMessage],
    [DIGEST, "unset", undefined, `${DIGEST} is not set.`],
    [DIGEST, "empty", "", `${DIGEST} is not set.`],
    [
      DIGEST,
      "upper case",
      TEST_EXPORT_CREDENTIAL_SHA256.toUpperCase().replace(/^./, "A"),
      digestMessage,
    ],
    [DIGEST, "63 characters", hex(63), digestMessage],
    [DIGEST, "65 characters", hex(65), digestMessage],
    [DIGEST, "not hexadecimal", `${hex(63)}z`, digestMessage],
    [DIGEST, "base64", Buffer.alloc(32, 7).toString("base64"), digestMessage],
    [DIGEST, "a trailing newline", `${hex(64)}\n`, digestMessage],
  ])(
    "%s %s fails startup naming the variable only",
    async (variable, _name, value, message) => {
      const error = await startupError({ ...VALID, [variable]: value }, [
        value ?? "",
        value?.trim() ?? "",
      ]);
      expect((error as Error).message).toBe(message);
      expect(startupFailureLine(error)).toBe(JSON.stringify({ msg: message }));
    },
  );

  it("valid values start the app", async () => {
    const app = await buildProductionApp({ env: VALID, logStream: silent });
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
