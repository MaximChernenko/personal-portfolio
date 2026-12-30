// Permanent route enumeration (story 5.1, AC6). On the production wiring:
// every recorded route has a valid policy, the public routes are exactly the
// list below (plus one route per file of the static CMS export when
// CMS_STATIC_DIR is set, story 4.1), every GET but the auth mount's
// get-session (story 7.1: HEAD stays unmatched) has its generated HEAD twin,
// and every other route
// answers the same 401 for two filled-in parameter values, with and without
// bogus credentials, without a pool connection. Routes later stories add are
// covered automatically; adding a public route means editing the list here.
//
// The same check runs on the test root so the 401 loop is not vacuous while
// production has no protected route, and there it also proves the recorder
// sees routes in nested plugins and their HEAD twins.
//
// Story 7.4: the 401 loop sends the CMS's CSRF headers; without them every
// state-changing owner and auth route answers 403 first. And no GET route
// changes state: production's GET and HEAD routes are exactly the reviewed
// read-only inventory below, so a new one fails here until it is reviewed.
import type { FastifyInstance } from "fastify";
import pg from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDatabase, type Database } from "#api/adapters/db/client.js";
import { POLICIES, routePolicyTable } from "#api/adapters/http/policies.js";
import { problemBody } from "#api/adapters/http/problem.js";
import { buildProductionApp } from "./production.js";
import {
  CMS_FIXTURE_ROUTES,
  writeCmsFixture,
} from "#api/testing/cms-fixture.js";
import { csrfGuarded } from "#api/adapters/http/csrf.js";
import {
  buildTestApp,
  productionTestEnv,
  TEST_CSRF_HEADERS,
} from "#api/testing/test-app.js";

const UNREACHABLE = "postgres://probe@127.0.0.1:9/probe";
const silent = { write: () => undefined };

/**
 * The only public routes production may serve: health, and the five Owner
 * sign-in routes (story 7.1; every other `/api/auth/*` path is unmatched).
 */
const PRODUCTION_PUBLIC = [
  "GET /api/health",
  "HEAD /api/health",
  "POST /api/auth/sign-in/email",
  "POST /api/auth/two-factor/verify-totp",
  "POST /api/auth/two-factor/verify-backup-code",
  "POST /api/auth/sign-out",
  "GET /api/auth/get-session",
];

/**
 * Production's GET and HEAD routes, each reviewed as read-only (story 7.4,
 * AD-14 "no state change on GET"): health; get-session, whose only writes
 * are the framework deleting a session it finds expired and, with the rate
 * limiter on, its `rateLimit` bookkeeping (insert or compare-and-set of the
 * caller's window, plus the lazy prune of expired rows), both accepted; the
 * Project list and item reads; Preview (story 8.8: one SELECT, nothing
 * locked, written or registered; story 13.1 adds a read of the live
 * Profile); the Profile read and its Preview (story 13.1: SELECTs only); the
 * export; the site publication status
 * (story 9.12: one read-only snapshot and the external reads, never the
 * attempt record). Static CMS files are added per file when
 * CMS_STATIC_DIR is set and only read memory.
 */
const PRODUCTION_READS = [
  "GET /api/health",
  "HEAD /api/health",
  "GET /api/auth/get-session",
  "GET /api/projects",
  "HEAD /api/projects",
  "GET /api/projects/:id",
  "HEAD /api/projects/:id",
  "GET /api/projects/:id/preview",
  "HEAD /api/projects/:id/preview",
  "GET /api/profile",
  "HEAD /api/profile",
  "GET /api/profile/preview",
  "HEAD /api/profile/preview",
  "GET /api/export",
  "HEAD /api/export",
  // Story 15.2: one SELECT, and one read of the private bucket.
  "GET /api/export/media/:id/:width",
  "HEAD /api/export/media/:id/:width",
  // Story 20.3: one SELECT each.
  "GET /api/export/cv/:sha256",
  "HEAD /api/export/cv/:sha256",
  "GET /api/profile/cv/:sha256",
  "HEAD /api/profile/cv/:sha256",
  "GET /api/profile/cv/:sha256/file",
  "HEAD /api/profile/cv/:sha256/file",
  "GET /api/profile/cv/:sha256/preview",
  "HEAD /api/profile/cv/:sha256/preview",
  "GET /api/site/publication",
  "HEAD /api/site/publication",
  // Story 15.1: one SELECT, and one read of the private bucket.
  "GET /api/media",
  "HEAD /api/media",
  "GET /api/media/:id/:width",
  "HEAD /api/media/:id/:width",
];

/** GET routes registered without a HEAD twin, on purpose. */
const WITHOUT_HEAD = new Set(["GET /api/auth/get-session"]);

/** The test root's public probes, on top of production's. */
const TEST_PUBLIC = [
  "POST /__test/api/projects",
  "GET /__test/api/projects",
  "HEAD /__test/api/projects",
  "GET /__test/api/projects/:id",
  "HEAD /__test/api/projects/:id",
  "PUT /__test/api/projects/:id",
  "POST /__test/api/projects/:id/discard",
  "POST /__test/api/projects/:id/publish",
  "POST /__test/api/projects/:id/unpublish",
  "DELETE /__test/api/projects/:id",
  "POST /__test/api/site/removals/:id/check",
  "GET /__test/api/profile",
  "HEAD /__test/api/profile",
  "PUT /__test/api/profile",
  "POST /__test/api/profile/discard",
  "POST /__test/api/profile/publish",
  "GET /__test/public/items/:id",
  "HEAD /__test/public/items/:id",
  "POST /__test/public/validate",
  "GET /__test/public/throw",
  "HEAD /__test/public/throw",
  "GET /__test/public/problems/:kind",
  "HEAD /__test/public/problems/:kind",
  "GET /__test/public/web-response",
  "HEAD /__test/public/web-response",
  "GET /__test/failing-send/ok",
  "HEAD /__test/failing-send/ok",
  "GET /__test/failing-send/throw",
  "HEAD /__test/failing-send/throw",
  "GET /__test/child/plain/:status",
  "HEAD /__test/child/plain/:status",
  "GET /__test/child/problem/:kind",
  "HEAD /__test/child/problem/:kind",
];

const PARAM_VALUES = ["1", "999999"];
const CREDENTIALS = [
  {},
  { cookie: "session=bogus", authorization: "Bearer bogus" },
];

function fillParams(url: string, value: string): string {
  return url
    .replace(/:[A-Za-z0-9_]+(\([^)]*\))?/g, value)
    .replace(/\*/g, value);
}

function label(route: { method: string; url: string }): string {
  return `${route.method} ${route.url}`;
}

async function assertRoutePolicies(
  app: FastifyInstance,
  expectedPublic: string[],
): Promise<void> {
  // Every pool, the production app's own included.
  const connect = vi.spyOn(pg.Pool.prototype, "connect");
  const table = routePolicyTable(app);
  expect(table.length).toBeGreaterThan(0);
  for (const route of table) {
    expect(POLICIES, label(route)).toContain(route.policy);
  }

  expect(
    table
      .filter((route) => route.policy === "public")
      .map(label)
      .sort(),
  ).toEqual([...expectedPublic].sort());

  const keys = new Set(table.map(label));
  for (const route of table.filter((r) => r.method === "GET")) {
    if (WITHOUT_HEAD.has(label(route))) {
      expect(keys, label(route)).not.toContain(`HEAD ${route.url}`);
      continue;
    }
    expect(keys, `HEAD twin of ${label(route)}`).toContain(`HEAD ${route.url}`);
  }

  const protectedRoutes = table.filter((route) => route.policy !== "public");
  let reference: { headers: Record<string, unknown>; body: string } | undefined;
  for (const route of protectedRoutes) {
    for (const value of PARAM_VALUES) {
      for (const headers of CREDENTIALS) {
        const response = await app.inject({
          method: route.method as "GET",
          url: fillParams(route.url, value),
          headers: { ...headers, ...TEST_CSRF_HEADERS },
        });
        const where = `${route.method} ${fillParams(route.url, value)}`;
        expect(response.statusCode, where).toBe(401);
        const responseHeaders: Record<string, unknown> = {
          ...response.headers,
        };
        delete responseHeaders.date;
        // Export refusals are uncacheable too (story 9.6, criterion 3), and
        // so is every answer about media (story 15.1) and the CV (story 20.3);
        // otherwise every refusal is the same.
        expect(responseHeaders["cache-control"], where).toBe(
          route.policy === "export"
            ? "no-store"
            : /^\/api\/(?:media|profile\/cv)/.test(route.url)
              ? "private, no-store"
              : undefined,
        );
        delete responseHeaders["cache-control"];
        if (route.method === "HEAD") {
          expect(response.body, where).toBe("");
        } else {
          expect(response.body, where).toBe(problemBody("unauthenticated"));
        }
        reference ??= { headers: responseHeaders, body: response.body };
        expect(responseHeaders, where).toEqual(reference.headers);
      }
    }
  }
  // Without the CSRF headers, every state-changing owner or auth route is
  // refused with 403 before its policy (story 7.4).
  for (const route of table.filter((r) => csrfGuarded(r.method, r))) {
    for (const headers of CREDENTIALS) {
      const response = await app.inject({
        method: route.method as "POST",
        url: fillParams(route.url, PARAM_VALUES[0]),
        headers: { ...headers, "content-type": "application/json" },
        payload: "{}",
      });
      expect(response.statusCode, label(route)).toBe(403);
      expect(response.body, label(route)).toBe(problemBody("forbidden"));
    }
  }
  expect(connect).not.toHaveBeenCalled();
}

const databases: Database[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(databases.splice(0).map((database) => database.destroy()));
});

describe("route enumeration (AC6)", () => {
  it("production wiring: every route has a policy, only health and the five auth routes are public, the rest is 401", async () => {
    const app = await buildProductionApp({
      env: productionTestEnv(UNREACHABLE),
      logStream: silent,
    });
    expect(
      routePolicyTable(app)
        .filter(
          (route) =>
            route.url.startsWith("/api/projects") ||
            route.url.startsWith("/api/export"),
        )
        .map((route) => `${label(route)} ${route.policy}`),
    ).toEqual([
      "GET /api/export export",
      "HEAD /api/export export",
      "GET /api/export/cv/:sha256 export",
      "HEAD /api/export/cv/:sha256 export",
      "GET /api/export/media/:id/:width export",
      "HEAD /api/export/media/:id/:width export",
      "GET /api/projects owner",
      "HEAD /api/projects owner",
      "POST /api/projects owner",
      "DELETE /api/projects/:id owner",
      "GET /api/projects/:id owner",
      "HEAD /api/projects/:id owner",
      "PUT /api/projects/:id owner",
      "POST /api/projects/:id/discard owner",
      "GET /api/projects/:id/preview owner",
      "HEAD /api/projects/:id/preview owner",
      "POST /api/projects/:id/publish owner",
      "POST /api/projects/:id/unpublish owner",
    ]);
    await assertRoutePolicies(app, PRODUCTION_PUBLIC);
    await app.close();
  });

  it("production wiring: no GET route changes state (the reviewed read-only inventory, story 7.4)", async () => {
    const app = await buildProductionApp({
      env: productionTestEnv(UNREACHABLE),
      logStream: silent,
    });
    const reads = routePolicyTable(app)
      .filter((route) => route.method === "GET" || route.method === "HEAD")
      .map(label);
    expect(reads.sort()).toEqual([...PRODUCTION_READS].sort());
    // Every other route is a state-changing method, and the CSRF guard
    // covers each one but the export's (none today).
    const writes = routePolicyTable(app).filter(
      (route) => route.method !== "GET" && route.method !== "HEAD",
    );
    expect(writes.length).toBeGreaterThan(0);
    for (const route of writes) {
      expect(csrfGuarded(route.method, route), label(route)).toBe(true);
    }
    await app.close();
  });

  it("production wiring with the CMS export: only its files are added as public routes", async () => {
    const fixture = writeCmsFixture();
    try {
      const app = await buildProductionApp({
        env: { ...productionTestEnv(UNREACHABLE), CMS_STATIC_DIR: fixture.dir },
        logStream: silent,
      });
      await assertRoutePolicies(app, [
        ...PRODUCTION_PUBLIC,
        ...CMS_FIXTURE_ROUTES,
      ]);
      // The protected routes are exactly those of production without the CMS.
      const plain = await buildProductionApp({
        env: productionTestEnv(UNREACHABLE),
        logStream: silent,
      });
      const protectedRoutes = (instance: FastifyInstance) =>
        routePolicyTable(instance)
          .filter((route) => route.policy !== "public")
          .map((route) => `${label(route)} ${route.policy}`);
      expect(protectedRoutes(app)).toEqual(protectedRoutes(plain));
      await plain.close();
      await app.close();
    } finally {
      fixture.remove();
    }
  });

  it("test root: the same check, with protected routes in nested plugins", async () => {
    const database = createDatabase(UNREACHABLE);
    databases.push(database);
    const app = await buildTestApp({
      database,
      lookups: { count: 0 },
      logStream: silent,
    });
    const table = routePolicyTable(app).map(
      (route) => `${label(route)} ${route.policy}`,
    );
    expect(table).toEqual(
      expect.arrayContaining([
        "GET /__test/owner/items/:id owner",
        "HEAD /__test/owner/items/:id owner",
        "POST /__test/owner/items owner",
        "GET /__test/export/items/:id export",
        "HEAD /__test/export/items/:id export",
        "GET /__test/child/plain/:status public",
        "HEAD /__test/child/plain/:status public",
        "GET /__test/child/problem/:kind public",
        "HEAD /__test/child/problem/:kind public",
      ]),
    );
    await assertRoutePolicies(app, [...PRODUCTION_PUBLIC, ...TEST_PUBLIC]);
    expect(database.pool.totalCount).toBe(0);
    // The loop above really covered protected routes: the five owner and
    // export probes, the ten production Project routes (Preview and its HEAD
    // twin included), the production export route with its HEAD twin, the
    // three site publication routes (story 9.12), the seven production
    // Profile routes (story 13.1: read and Preview with their HEAD twins,
    // Save, Discard, Publish), the six media routes (story 15.1; Delete, story
    // 20.3) and the nine of the CV (story 20.3: upload, details, file, preview and
    // the build's, the last four with their HEAD twins).
    expect(
      routePolicyTable(app).filter((route) => route.policy !== "public"),
    ).toHaveLength(47);
    await app.close();
  });
});
