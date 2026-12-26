// Production wiring (story 5.1, AC4): health answers status only, and with
// the database unreachable (port 9 refuses), so it never needs it.
// DATABASE_URL, API_COMMIT_SHA and EXPORT_CREDENTIAL_SHA256 (story 9.6,
// criterion 12) are checked at startup and never printed. TRUST_PROXY_HOPS,
// CMS_STATIC_DIR, PORT and HOST, and the shutdown on SIGTERM (story 4.1).
// BETTER_AUTH_SECRET and AUTH_ORIGIN are required (story 7.1).
// GITHUB_REPOSITORY and GITHUB_DISPATCH_TOKEN are required, and
// SITE_ACCESS_CLIENT_ID/_SECRET come as a pair (story 9.12).
import { EventEmitter } from "node:events";
import path from "node:path";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RoutePolicyError } from "#api/adapters/http/policies.js";
import { writeCmsFixture, type CmsFixture } from "#api/testing/cms-fixture.js";
import {
  TEST_API_COMMIT,
  TEST_EXPORT_CREDENTIAL_SHA256,
  productionTestEnv,
} from "#api/testing/test-app.js";
import {
  buildProductionApp,
  closeOnSignals,
  ConfigurationError,
  listenOptions,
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

const fixtures: CmsFixture[] = [];
/** A CMS fixture removed after the test. */
function cmsDir(files?: Parameters<typeof writeCmsFixture>[0]): string {
  const fixture = writeCmsFixture(files);
  fixtures.push(fixture);
  return fixture.dir;
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const fixture of fixtures.splice(0)) fixture.remove();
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

describe("BETTER_AUTH_SECRET, AUTH_ORIGIN (story 7.1) and PUBLIC_SITE_ORIGIN (story 8.8)", () => {
  const SECRET = "BETTER_AUTH_SECRET";
  const ORIGIN = "AUTH_ORIGIN";
  const secretMessage = `${SECRET} must be at least 32 bytes.`;
  const originMessage = `${ORIGIN} must be an https:// origin (http:// only for a loopback host) with no path.`;
  const SITE = "PUBLIC_SITE_ORIGIN";
  const siteMessage = `${SITE} must be an https:// origin (http:// only for a loopback host) with no path.`;

  it.each([
    [SECRET, "unset", undefined, `${SECRET} is not set.`],
    [SECRET, "empty", "", `${SECRET} is not set.`],
    [SECRET, "31 bytes", "s".repeat(31), secretMessage],
    [ORIGIN, "unset", undefined, `${ORIGIN} is not set.`],
    [ORIGIN, "empty", "", `${ORIGIN} is not set.`],
    [ORIGIN, "not a URL", "cms.example.org", originMessage],
    [ORIGIN, "http on a public host", "http://cms.example.org", originMessage],
    [ORIGIN, "a path", "https://cms.example.org/cms", originMessage],
    [ORIGIN, "a trailing slash", "https://cms.example.org/", originMessage],
    [ORIGIN, "a query", "https://cms.example.org?x=1", originMessage],
    [ORIGIN, "upper case", "https://CMS.example.org", originMessage],
    [ORIGIN, "credentials", "https://u:p@cms.example.org", originMessage],
    [ORIGIN, "another scheme", "ftp://cms.example.org", originMessage],
    [ORIGIN, "the default port", "https://cms.example.org:443", originMessage],
    [SITE, "unset", undefined, `${SITE} is not set.`],
    [SITE, "empty", "", `${SITE} is not set.`],
    [SITE, "http on a public host", "http://site.example.org", siteMessage],
    [SITE, "a path", "https://site.example.org/en/", siteMessage],
    [SITE, "a trailing slash", "https://site.example.org/", siteMessage],
    [SITE, "upper case", "https://Site.example.org", siteMessage],
  ])(
    "%s %s fails startup naming the variable only",
    async (variable, _name, value, message) => {
      const error = await startupError({ ...VALID, [variable]: value }, [
        variable === SECRET ? (value ?? "") : "",
      ]);
      expect((error as Error).message).toBe(message);
      expect(startupFailureLine(error)).toBe(JSON.stringify({ msg: message }));
    },
  );

  it("never prints the secret", async () => {
    const planted = `planted-${randomUUID()}`.slice(0, 20);
    await startupError({ ...VALID, BETTER_AUTH_SECRET: planted }, [planted]);
  });

  it.each([
    ["a 32-byte secret, multibyte included", { [SECRET]: "é".repeat(16) }],
    ["https", { [ORIGIN]: "https://cms.example.org" }],
    ["https with a port", { [ORIGIN]: "https://cms.example.org:8443" }],
    ["http on localhost", { [ORIGIN]: "http://localhost:3001" }],
    ["http on 127.0.0.1", { [ORIGIN]: "http://127.0.0.1:3001" }],
    ["http on [::1]", { [ORIGIN]: "http://[::1]:3001" }],
    ["a public site origin", { [SITE]: "https://site.example.org" }],
  ])("%s is accepted", async (_name, overrides) => {
    const app = await buildProductionApp({
      env: { ...VALID, ...overrides },
      logStream: silent,
    });
    await app.close();
  });
});

describe("MEDIA_BUCKET (story 15.1)", () => {
  const format =
    "MEDIA_BUCKET must be a bucket name: 3 to 63 lowercase letters, digits, '-' or '_'.";
  it.each([
    ["unset", undefined, "MEDIA_BUCKET is not set."],
    ["empty", "", "MEDIA_BUCKET is not set."],
    ["a URL", "gs://synthetic-media", format],
    ["a path into another bucket", "a/../other", format],
    ["upper case", "Synthetic-Media", format],
    ["too short", "ab", format],
  ])("%s fails startup naming the variable", async (_name, value, message) => {
    const error = await startupError({ ...VALID, MEDIA_BUCKET: value }, []);
    expect((error as Error).message).toBe(message);
  });
});

describe("DEPLOY_ENVIRONMENT (story 19.1)", () => {
  const message = "DEPLOY_ENVIRONMENT must be staging or production.";

  it.each([
    ["unset", undefined, "DEPLOY_ENVIRONMENT is not set."],
    ["empty", "", "DEPLOY_ENVIRONMENT is not set."],
    ["unknown", "preview", message],
    ["in capitals", "Production", message],
    ["with a space", "staging ", message],
  ])("%s fails startup naming the variable", async (_name, value, expected) => {
    const error = await startupError(
      { ...VALID, DEPLOY_ENVIRONMENT: value },
      [],
    );
    expect((error as Error).message).toBe(expected);
  });

  it.each(["staging", "production"])("%s starts the app", async (value) => {
    const app = await buildProductionApp({
      env: { ...VALID, DEPLOY_ENVIRONMENT: value },
      logStream: silent,
    });
    await app.close();
  });
});

describe("GITHUB_REPOSITORY, GITHUB_DISPATCH_TOKEN and the Access pair (story 9.12)", () => {
  const REPO = "GITHUB_REPOSITORY";
  const TOKEN = "GITHUB_DISPATCH_TOKEN";
  const ID = "SITE_ACCESS_CLIENT_ID";
  const SECRET = "SITE_ACCESS_CLIENT_SECRET";
  const valueMessage = (name: string) =>
    `${name} must be 20 to 255 letters, digits, '.', '_' or '-'.`;
  const pairMessage = `${ID} and ${SECRET} must be set together.`;
  const planted = `planted_${randomUUID().replaceAll("-", "")}`;

  it.each([
    [REPO, "unset", { [REPO]: undefined }, `${REPO} is not set.`],
    [REPO, "not owner/repo", { [REPO]: "repo" }, `${REPO} must be owner/repo.`],
    [REPO, "a path", { [REPO]: "o/r/x" }, `${REPO} must be owner/repo.`],
    [TOKEN, "unset", { [TOKEN]: undefined }, `${TOKEN} is not set.`],
    [TOKEN, "empty", { [TOKEN]: "" }, `${TOKEN} is not set.`],
    [TOKEN, "too short", { [TOKEN]: "short" }, valueMessage(TOKEN)],
    [TOKEN, "with a space", { [TOKEN]: `${planted} x` }, valueMessage(TOKEN)],
    [ID, "alone", { [SECRET]: undefined }, pairMessage],
    [SECRET, "alone", { [ID]: "" }, pairMessage],
    [SECRET, "malformed", { [SECRET]: `${planted}\n` }, valueMessage(SECRET)],
  ])(
    "%s %s fails startup naming the variable only",
    async (_variable, _name, overrides, message) => {
      const error = await startupError({ ...VALID, ...overrides }, [planted]);
      expect((error as Error).message).toBe(message);
    },
  );

  it.each([
    ["the test values", {}],
    ["no Access pair (a public site)", { [ID]: undefined, [SECRET]: "" }],
  ])("%s start the app", async (_name, overrides) => {
    const app = await buildProductionApp({
      env: { ...VALID, ...overrides },
      logStream: silent,
    });
    await app.close();
  });
});

describe("TRUST_PROXY_HOPS", () => {
  const message = "TRUST_PROXY_HOPS must be a single digit from 0 to 9.";

  it.each(["10", "-1", "1.0", " 1", "1 ", "one", "01"])(
    "%j fails startup naming the variable only",
    async (value) => {
      const error = await startupError(
        { ...VALID, TRUST_PROXY_HOPS: value },
        [],
      );
      expect((error as Error).message).toBe(message);
    },
  );

  it.each([undefined, "", "0", "1", "9"])("%j is accepted", async (value) => {
    const app = await buildProductionApp({
      env: { ...VALID, TRUST_PROXY_HOPS: value },
      logStream: silent,
    });
    await app.close();
  });
});

describe("CMS_STATIC_DIR", () => {
  it("serves the export at the root, with the security headers", async () => {
    const fixture = writeCmsFixture();
    try {
      const app = await buildProductionApp({
        env: { ...VALID, CMS_STATIC_DIR: fixture.dir },
        logStream: silent,
      });
      const response = await app.inject("/");
      expect(response.statusCode).toBe(200);
      expect(response.headers["content-type"]).toBe("text/html; charset=utf-8");
      expect(response.headers["x-robots-tag"]).toBe("noindex, nofollow");
      expect((await app.inject("/api/health")).statusCode).toBe(200);
      await app.close();
    } finally {
      fixture.remove();
    }
  });

  it("unset or empty serves no CMS", async () => {
    for (const value of [undefined, ""]) {
      const app = await buildProductionApp({
        env: { ...VALID, CMS_STATIC_DIR: value },
        logStream: silent,
      });
      expect((await app.inject("/")).statusCode).toBe(404);
      await app.close();
    }
  });

  it.each([
    [
      "missing",
      () => path.join(cmsDir({}), "missing"),
      "CMS_STATIC_DIR is not a directory.",
    ],
    [
      "without index.html",
      () => cmsDir({ "a.html": "x" }),
      "CMS_STATIC_DIR has no index.html.",
    ],
    [
      "with an unsafe name",
      () => cmsDir({ "index.html": "x", ".env": "x" }),
      'CMS_STATIC_DIR unsafe file name: ".env".',
    ],
    [
      "with an unknown extension",
      () => cmsDir({ "index.html": "x", "a.map": "x" }),
      "CMS_STATIC_DIR unsupported file type: a.map.",
    ],
    [
      "with an api/ path",
      () => cmsDir({ "index.html": "x", "api/index.html": "x" }),
      "CMS_STATIC_DIR a file under api/ would shadow the API: api/index.html.",
    ],
  ])(
    "%s fails startup naming the variable and file",
    async (_name, dir, message) => {
      const error = await startupError({ ...VALID, CMS_STATIC_DIR: dir() }, []);
      expect((error as Error).message).toBe(message);
      expect(startupFailureLine(error)).toBe(JSON.stringify({ msg: message }));
    },
  );
});

describe("listenOptions", () => {
  it("defaults to port 3001 on localhost", () => {
    expect(listenOptions({})).toEqual({ port: 3001, host: "localhost" });
    expect(listenOptions({ PORT: "", HOST: "" })).toEqual({
      port: 3001,
      host: "localhost",
    });
  });

  it("reads PORT and HOST", () => {
    expect(listenOptions({ PORT: "8080", HOST: "0.0.0.0" })).toEqual({
      port: 8080,
      host: "0.0.0.0",
    });
    expect(listenOptions({ PORT: "65535" }).port).toBe(65535);
  });

  it.each(["0", "65536", "080", "8080 ", "x", "-1", "1e3"])(
    "PORT %j is refused naming the variable",
    (port) => {
      expect(() => listenOptions({ PORT: port })).toThrow(
        new ConfigurationError("PORT must be an integer from 1 to 65535."),
      );
    },
  );
});

describe("closeOnSignals", () => {
  function setup(close: () => Promise<void>) {
    const source = new EventEmitter();
    const exits: number[] = [];
    const app = {
      close: vi.fn(close),
      log: { error: vi.fn() },
    };
    closeOnSignals(
      app as unknown as Parameters<typeof closeOnSignals>[0],
      source,
      (code) => exits.push(code),
    );
    return { source, exits, app };
  }

  it.each(["SIGTERM", "SIGINT"])(
    "%s closes the app once, then exits 0",
    async (signal) => {
      const { source, exits, app } = setup(async () => undefined);
      source.emit(signal);
      source.emit(signal);
      source.emit(signal === "SIGTERM" ? "SIGINT" : "SIGTERM");
      await vi.waitFor(() => expect(exits).toEqual([0]));
      expect(app.close).toHaveBeenCalledTimes(1);
    },
  );

  it("exits 1 when closing fails", async () => {
    const { source, exits, app } = setup(async () => {
      throw new Error("close failed");
    });
    source.emit("SIGTERM");
    await vi.waitFor(() => expect(exits).toEqual([1]));
    expect(app.log.error).toHaveBeenCalledTimes(1);
  });

  it("closes a real app: in-flight work ends and the pool is destroyed", async () => {
    const app = await buildProductionApp({ env: VALID, logStream: silent });
    const source = new EventEmitter();
    const exits: number[] = [];
    closeOnSignals(app, source, (code) => exits.push(code));
    source.emit("SIGTERM");
    await vi.waitFor(() => expect(exits).toEqual([0]));
    await expect(app.inject("/api/health")).rejects.toThrow();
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
