// Security headers (story 4.1): every response carries them, whichever path
// produced it: a handler, the guard's 401 and 404, a pre-routing framework
// error, the backstop and the raw 500 written when a later `onSend` hook
// fails.
import type { InjectOptions } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, type Database } from "#api/adapters/db/client.js";
import { buildTestApp } from "#api/testing/test-app.js";
import { SECURITY_HEADERS } from "./security-headers.js";

let database: Database;
let app: Awaited<ReturnType<typeof buildTestApp>>;

beforeAll(async () => {
  database = createDatabase("postgres://probe@127.0.0.1:9/probe");
  app = await buildTestApp({
    database,
    lookups: { count: 0 },
    logStream: { write: () => undefined },
  });
});

afterAll(async () => {
  await app.close();
});

const CASES: readonly [string, InjectOptions, number][] = [
  ["a public handler", { method: "GET", url: "/api/health" }, 200],
  ["its HEAD twin", { method: "HEAD", url: "/api/health" }, 200],
  ["an unknown path", { method: "GET", url: "/nope" }, 404],
  ["an unknown API path", { method: "GET", url: "/api/nope" }, 404],
  ["an owner route", { method: "GET", url: "/api/projects" }, 401],
  ["the export route", { method: "GET", url: "/api/export" }, 401],
  ["an undecodable URL", { method: "GET", url: "/%zz" }, 404],
  [
    "a child error normalized by the backstop",
    { method: "GET", url: "/__test/child/plain/403" },
    403,
  ],
  [
    "the raw 500 after a failing onSend hook",
    { method: "GET", url: "/__test/failing-send/throw" },
    500,
  ],
];

describe("every response carries the security headers", () => {
  it.each(CASES)("%s", async (_name, request, status) => {
    const response = await app.inject(request);
    expect(response.statusCode).toBe(status);
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      expect(response.headers[name], name).toBe(value);
    }
  });
});

it("sets HSTS, noindex and frame-ancestors 'none' exactly", () => {
  expect(SECURITY_HEADERS["strict-transport-security"]).toBe(
    "max-age=31536000; includeSubDomains",
  );
  expect(SECURITY_HEADERS["x-robots-tag"]).toBe("noindex, nofollow");
  expect(SECURITY_HEADERS["content-security-policy"]).toBe(
    "base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
  );
});
