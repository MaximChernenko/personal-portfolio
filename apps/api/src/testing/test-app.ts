// Test composition root (story 5.1). Test-only: excluded from the build, and
// production code never imports it (src/testing/isolation.test.ts proves the
// production program does not reach it). Nothing selects it at runtime: no
// env var, flag or argument.
//
// It serves the production routes plus `/__test` probes on the same security
// frame, so the fail-closed guard can be exercised on owner and export routes.
// It uses the real auth stack (story 7.1): owner probes are reachable only
// with a stamped Owner session, exactly as in production, and the export
// route and probe only with the export credential (story 9.6). The auth
// secret and the export credential are random per test process
// (`TEST_AUTH_SECRET`, `TEST_EXPORT_CREDENTIAL`); the test root holds only the
// credential's digest. There is no `public` twin of the export handler.
// The rate limiter is off unless a test opts in with production's constant
// (story 7.4); the CSRF guard is always on, with the test origin (or the
// origin a caller passes, story 8.1: the browser tests' server).
//
// It also serves the production Project handlers as `public` routes under
// `/__test/api/projects` (stories 5.2, 5.3, 5.7 and 9.5), and the Profile's
// under `/__test/api/profile` (story 13.1), so tests reach the real create,
// read, Save, Discard and Publish paths over HTTP while production keeps them
// `owner`.
//
// Story 9.12: deploy-site's GitHub and the public site's `version.json` are
// the stub of site-stub.ts (a `fetch` behind the real adapters), so no test
// calls GitHub or Cloudflare; a test passes its own `SiteStub` to set modes
// and count dispatches. The status reuses no external read (`siteCacheMs`
// 0) unless a test asks.
//
// Story 15.1: the media bucket is in memory (media-store.ts); image processing
// is the real one unless a test passes its own.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { CSRF_HEADER } from "@portfolio/contracts";
import type { FastifyPluginAsync } from "fastify";
import { sql } from "kysely";
import type { Database } from "#api/adapters/db/client.js";
import { buildApp } from "#api/adapters/http/app.js";
import type { CmsFile } from "#api/adapters/http/cms-static.js";
import type { LogStream } from "#api/adapters/http/logging.js";
import {
  PROBLEM_CONTENT_TYPE,
  sendProblem,
} from "#api/adapters/http/problem.js";
import { profileHandlers } from "#api/adapters/http/profile.js";
import {
  jsonBodiesOnly,
  projectHandlers,
} from "#api/adapters/http/projects.js";
import { siteHandlers } from "#api/adapters/http/site.js";
import type { ImageProcessor } from "#api/adapters/image-processing.js";
import type { MediaStorage } from "#api/adapters/media-storage.js";
import { CHECK_LIMITS } from "#api/domain/removal-check.js";
import { ownerAuth, productionRoutes } from "#api/production.js";
import { MemoryMediaStore } from "./media-store.js";
import {
  SiteStub,
  TEST_GITHUB_REPOSITORY,
  TEST_GITHUB_TOKEN,
  TEST_SITE_ACCESS,
} from "./site-stub.js";

export const TEST_PREFIX = "/__test";

/** This test process's export credential: 32 random bytes as 64 lowercase hex. */
export const TEST_EXPORT_CREDENTIAL = randomBytes(32).toString("hex");

/** SHA-256 of `TEST_EXPORT_CREDENTIAL`, as `EXPORT_CREDENTIAL_SHA256` holds it. */
export const TEST_EXPORT_CREDENTIAL_SHA256 = createHash("sha256")
  .update(TEST_EXPORT_CREDENTIAL, "utf8")
  .digest("hex");

/** This test process's auth secret: 32 random bytes, base64url. */
export const TEST_AUTH_SECRET = randomBytes(32).toString("base64url");

/** The origin the test root's auth trusts; requests send it as `Origin`. */
export const TEST_AUTH_ORIGIN = "http://localhost";

/** The public site origin the test root's Preview reports (story 8.8). */
export const TEST_PUBLIC_SITE_ORIGIN = "http://localhost:3100";

/**
 * The CMS's CSRF headers (story 7.4): the test origin and the fixed custom
 * header. A state-changing request on an owner or auth route needs them to
 * reach its policy.
 */
export const TEST_CSRF_HEADERS: Readonly<Record<string, string>> = {
  origin: TEST_AUTH_ORIGIN,
  [CSRF_HEADER.name]: CSRF_HEADER.value,
};

/** The commit the test root's export reports. */
export const TEST_API_COMMIT = randomBytes(20).toString("hex");

/**
 * A valid production environment for `buildProductionApp`: the database URL,
 * the test commit, the test credential's digest and the test auth settings.
 */
export function productionTestEnv(databaseUrl: string): NodeJS.ProcessEnv {
  return {
    DATABASE_URL: databaseUrl,
    API_COMMIT_SHA: TEST_API_COMMIT,
    EXPORT_CREDENTIAL_SHA256: TEST_EXPORT_CREDENTIAL_SHA256,
    BETTER_AUTH_SECRET: TEST_AUTH_SECRET,
    AUTH_ORIGIN: TEST_AUTH_ORIGIN,
    PUBLIC_SITE_ORIGIN: TEST_PUBLIC_SITE_ORIGIN,
    DEPLOY_ENVIRONMENT: "staging",
    GITHUB_REPOSITORY: TEST_GITHUB_REPOSITORY,
    GITHUB_DISPATCH_TOKEN: TEST_GITHUB_TOKEN,
    SITE_ACCESS_CLIENT_ID: TEST_SITE_ACCESS.clientId,
    SITE_ACCESS_CLIENT_SECRET: TEST_SITE_ACCESS.clientSecret,
    MEDIA_BUCKET: "synthetic-media",
  };
}

/** A stub whose `follow` mode serves this database's desired version. */
export function siteStubFor(database: Database): SiteStub {
  return new SiteStub(async () => {
    const { rows } = await sql<{ content_version: string }>`
      SELECT content_version FROM site_state
    `.execute(database.db);
    return Number(rows[0]?.content_version ?? 0);
  });
}

/** In the thrown probe error's message, an enumerable property and its cause. */
export const THROWN_SENTINEL = `thrown-sentinel-${randomUUID()}`;

/** Body limit of the public validate probe, in bytes. */
export const VALIDATE_BODY_LIMIT = 1024;

/** Counts every lookup a probe would make: child hooks, handlers, queries. */
export interface Lookups {
  count: number;
}

export interface TestAppOptions {
  readonly database: Database;
  readonly lookups: Lookups;
  readonly logStream?: LogStream;
  /**
   * The rate limiter's switch (story 7.4): off by default here, so unrelated
   * tests share 127.0.0.1 freely. The throttling tests pass production's
   * `AUTH_RATE_LIMIT`.
   */
  readonly rateLimit?: boolean;
  /** Trusted proxy hops, as production's TRUST_PROXY_HOPS; default 0. */
  readonly trustProxyHops?: number;
  /**
   * The origin auth trusts and the CSRF guard requires (story 8.1), as
   * production's AUTH_ORIGIN; default `TEST_AUTH_ORIGIN`. The browser tests'
   * server (e2e-server.ts) passes the origin the browser loads the CMS from.
   */
  readonly origin?: string;
  /**
   * Production's PUBLIC_SITE_ORIGIN (story 8.8); default
   * `TEST_PUBLIC_SITE_ORIGIN`. The browser tests' server passes the static
   * site host's origin, so Preview's links lead to the built site.
   */
  readonly publicSiteOrigin?: string;
  /** The static CMS files, served at the root as production does; none by default. */
  readonly cms?: readonly CmsFile[];
  /** Extra test-only routes under `/__test` (e2e-server.ts's probes); none by default. */
  readonly extraProbes?: FastifyPluginAsync;
  /** The stub GitHub and site (story 9.12); `siteStubFor(database)` by default. */
  readonly siteStub?: SiteStub;
  /** How long the status reuses external reads; 0 (never) by default. */
  readonly siteCacheMs?: number;
  /** The media bucket (story 15.1); a new `MemoryMediaStore` by default. */
  readonly mediaStorage?: MediaStorage;
  /** Production's image processing by default. */
  readonly imageProcessor?: ImageProcessor;
}

/** Valid problems a public probe sends as-is, with an `x-probe` header. */
export const VALID_PROBLEMS = {
  unauthenticated: JSON.stringify({
    type: "about:blank",
    title: "Unauthorized",
    status: 401,
    code: "unauthenticated",
  }),
  forbidden: JSON.stringify({
    title: "Forbidden",
    status: 403,
    code: "forbidden",
  }),
  validation_failed: JSON.stringify({
    title: "Unprocessable Entity",
    status: 422,
    code: "validation_failed",
    instance: "/probe",
  }),
  precondition_failed: JSON.stringify({
    title: "Precondition Failed",
    status: 412,
    code: "precondition_failed",
    reason: "saved_elsewhere",
  }),
} as const;

export type ValidProblemKind = keyof typeof VALID_PROBLEMS;

const VALID_PROBLEM_STATUS: Record<ValidProblemKind, number> = {
  unauthenticated: 401,
  forbidden: 403,
  validation_failed: 422,
  precondition_failed: 412,
};

/** application/problem+json bodies that are not valid problems for their response. */
export const INVALID_PROBLEMS = {
  // Unknown code.
  "unknown-code": {
    status: 403,
    body: JSON.stringify({ title: "Forbidden", status: 403, code: "nope" }),
  },
  // 412 without the required reason.
  "missing-reason": {
    status: 412,
    body: JSON.stringify({
      title: "Precondition Failed",
      status: 412,
      code: "precondition_failed",
    }),
  },
  // The document's status differs from the response status.
  "status-mismatch": {
    status: 403,
    body: JSON.stringify({
      title: "Unauthorized",
      status: 401,
      code: "unauthenticated",
    }),
  },
} as const;

export type InvalidProblemKind = keyof typeof INVALID_PROBLEMS;

const ID_PARAMS = {
  type: "object",
  properties: { id: { type: "integer", minimum: 1, maximum: 2147483647 } },
  required: ["id"],
} as const;

const ITEM_BODY = {
  type: "object",
  properties: { label: { type: "string", minLength: 1, maxLength: 64 } },
  required: ["label"],
  additionalProperties: false,
} as const;

interface Item {
  id: number;
  label: string;
}

async function findItem(
  { database, lookups }: TestAppOptions,
  id: unknown,
): Promise<Item | undefined> {
  lookups.count += 1;
  const { rows } = await sql<Item>`
    SELECT id, label FROM fixture_item WHERE id = ${Number(id)}
  `.execute(database.db);
  return rows[0];
}

/**
 * The production Project handlers, as `public` routes. Preview has no public
 * twin (story 8.8): it is reachable only as `owner`, so its tests prove the
 * Owner-only boundary rather than bypass it.
 */
function publicProjectRoutes(
  { database }: TestAppOptions,
  stub: SiteStub,
): FastifyPluginAsync {
  return async (app) => {
    const handlers = projectHandlers({
      database,
      publicSiteOrigin: TEST_PUBLIC_SITE_ORIGIN,
      github: stub.githubPort(),
    });
    jsonBodiesOnly(app);
    app.post("/projects", { config: { policy: "public" } }, handlers.create);
    app.get("/projects", { config: { policy: "public" } }, handlers.list);
    app.get("/projects/:id", { config: { policy: "public" } }, handlers.read);
    app.put("/projects/:id", { config: { policy: "public" } }, handlers.save);
    app.post(
      "/projects/:id/discard",
      { config: { policy: "public" } },
      handlers.discard,
    );
    app.post(
      "/projects/:id/publish",
      { config: { policy: "public" } },
      handlers.publish,
    );
    app.post(
      "/projects/:id/unpublish",
      { config: { policy: "public" } },
      handlers.unpublish,
    );
    app.delete(
      "/projects/:id",
      { config: { policy: "public" } },
      handlers.remove,
    );
  };
}

/**
 * The production Profile handlers, as `public` routes (story 13.1). Like
 * Project Preview, Profile Preview has no public twin.
 */
function publicProfileRoutes(
  { database }: TestAppOptions,
  stub: SiteStub,
): FastifyPluginAsync {
  return async (app) => {
    const handlers = profileHandlers({
      database,
      publicSiteOrigin: TEST_PUBLIC_SITE_ORIGIN,
      github: stub.githubPort(),
    });
    jsonBodiesOnly(app);
    app.get("/profile", { config: { policy: "public" } }, handlers.read);
    app.put("/profile", { config: { policy: "public" } }, handlers.save);
    app.post(
      "/profile/discard",
      { config: { policy: "public" } },
      handlers.discard,
    );
    app.post(
      "/profile/publish",
      { config: { policy: "public" } },
      handlers.publish,
    );
  };
}

function probeRoutes(
  options: TestAppOptions,
  stub: SiteStub,
): FastifyPluginAsync {
  const { lookups } = options;
  return async (app) => {
    // The removal check's production handler, as a `public` route (12.1).
    app.post(
      "/api/site/removals/:id/check",
      { config: { policy: "public" } },
      siteHandlers({
        database: options.database,
        github: stub.githubPort(),
        siteVersion: stub.siteVersionPort(TEST_PUBLIC_SITE_ORIGIN),
        askSite: stub.removalProbe(TEST_PUBLIC_SITE_ORIGIN),
        checkLimits: { ...CHECK_LIMITS, pauseMs: 20 },
        publicSiteOrigin: TEST_PUBLIC_SITE_ORIGIN,
        cacheMs: 0,
      }).checkRemoval,
    );
    await app.register(publicProjectRoutes(options, stub), { prefix: "/api" });
    await app.register(publicProfileRoutes(options, stub), { prefix: "/api" });

    // Owner probes inside a child plugin whose own hooks count lookups.
    await app.register(
      async (owner) => {
        owner.addHook("onRequest", async () => {
          lookups.count += 1;
        });
        owner.addHook("preHandler", async () => {
          lookups.count += 1;
        });
        owner.get(
          "/items/:id",
          { config: { policy: "owner" }, schema: { params: ID_PARAMS } },
          async (request) =>
            (await findItem(options, (request.params as { id: unknown }).id)) ??
            null,
        );
        owner.post(
          "/items",
          { config: { policy: "owner" }, schema: { body: ITEM_BODY } },
          async (_request, reply) => {
            lookups.count += 1;
            return reply.code(201).send({ created: true });
          },
        );
      },
      { prefix: "/owner" },
    );

    app.get(
      "/export/items/:id",
      { config: { policy: "export" }, schema: { params: ID_PARAMS } },
      async (request) =>
        (await findItem(options, (request.params as { id: unknown }).id)) ??
        null,
    );

    // Public control: the same lookup, served.
    app.get(
      "/public/items/:id",
      { config: { policy: "public" }, schema: { params: ID_PARAMS } },
      async (request, reply) => {
        const item = await findItem(
          options,
          (request.params as { id: unknown }).id,
        );
        return item ?? sendProblem(reply, "not_found");
      },
    );

    app.post(
      "/public/validate",
      {
        config: { policy: "public" },
        bodyLimit: VALIDATE_BODY_LIMIT,
        schema: { body: ITEM_BODY },
      },
      async () => ({ ok: true }),
    );

    app.get("/public/throw", { config: { policy: "public" } }, async () => {
      const error = new Error(`boom ${THROWN_SENTINEL}`, {
        cause: Object.assign(new Error(`cause ${THROWN_SENTINEL}`), {
          code: "PROBE_CAUSE",
        }),
      });
      throw Object.assign(error, {
        detail: THROWN_SENTINEL,
        code: `bad code ${THROWN_SENTINEL}`,
      });
    });

    app.get(
      "/public/problems/:kind",
      { config: { policy: "public" } },
      async (request, reply) => {
        const kind = (request.params as { kind: string })
          .kind as ValidProblemKind;
        if (!Object.hasOwn(VALID_PROBLEMS, kind)) {
          return sendProblem(reply, "not_found");
        }
        return reply
          .code(VALID_PROBLEM_STATUS[kind])
          .header("x-probe", "valid-problem")
          .type(PROBLEM_CONTENT_TYPE)
          .send(VALID_PROBLEMS[kind]);
      },
    );

    // A handler returning a web Response with an error status and a body
    // that must not reach the client.
    app.get(
      "/public/web-response",
      { config: { policy: "public" } },
      async () => new Response(`stack ${THROWN_SENTINEL}`, { status: 500 }),
    );

    // A child plugin whose own onSend hook throws, after the root backstop.
    await app.register(
      async (failing) => {
        failing.addHook("onSend", async () => {
          throw new Error(`onSend ${THROWN_SENTINEL}`);
        });
        failing.get("/ok", { config: { policy: "public" } }, async () => ({
          ok: true,
        }));
        failing.get("/throw", { config: { policy: "public" } }, async () => {
          throw new Error(`handler ${THROWN_SENTINEL}`);
        });
      },
      { prefix: "/failing-send" },
    );

    // A child plugin with its own error handler that answers in plain JSON,
    // echoing the error message: the root backstop must normalize it.
    await app.register(
      async (child) => {
        child.setErrorHandler<Error & { statusCode?: number }>(
          (error, _request, reply) =>
            reply
              .code(error.statusCode ?? 500)
              .send({ error: error.message, detail: THROWN_SENTINEL }),
        );
        child.get(
          "/plain/:status",
          { config: { policy: "public" } },
          async (request) => {
            const status = Number(
              (request.params as { status: string }).status,
            );
            throw Object.assign(new Error(`plain ${THROWN_SENTINEL}`), {
              statusCode: status,
            });
          },
        );
        child.get(
          "/problem/:kind",
          { config: { policy: "public" } },
          async (request, reply) => {
            const kind = (request.params as { kind: string })
              .kind as InvalidProblemKind;
            if (!Object.hasOwn(INVALID_PROBLEMS, kind)) {
              return sendProblem(reply, "not_found");
            }
            const { status, body } = INVALID_PROBLEMS[kind];
            return reply.code(status).type(PROBLEM_CONTENT_TYPE).send(body);
          },
        );
      },
      { prefix: "/child" },
    );
  };
}

/** The production routes plus the `/__test` probes, on the same frame. */
export async function buildTestApp(options: TestAppOptions) {
  const origin = options.origin ?? TEST_AUTH_ORIGIN;
  const stub = options.siteStub ?? siteStubFor(options.database);
  const publicSiteOrigin = options.publicSiteOrigin ?? TEST_PUBLIC_SITE_ORIGIN;
  const auth = await ownerAuth(options.database, {
    secret: TEST_AUTH_SECRET,
    origin,
    rateLimit: options.rateLimit ?? false,
  });
  return buildApp({
    logStream: options.logStream,
    exportCredentialDigest: Buffer.from(TEST_EXPORT_CREDENTIAL_SHA256, "hex"),
    ownerAuthenticated: auth.ownerAuthenticated,
    csrfOrigin: origin,
    trustProxyHops: options.trustProxyHops,
    routes: async (app) => {
      await app.register(
        productionRoutes({
          database: options.database,
          ownerAuth: auth,
          commit: TEST_API_COMMIT,
          publicSiteOrigin,
          github: stub.githubPort(),
          siteVersion: stub.siteVersionPort(publicSiteOrigin),
          askSite: stub.removalProbe(publicSiteOrigin),
          // The approved limits (story 12.1), but for the pause.
          removalCheckLimits: { ...CHECK_LIMITS, pauseMs: 20 },
          siteCacheMs: options.siteCacheMs ?? 0,
          mediaStorage: options.mediaStorage ?? new MemoryMediaStore(),
          imageProcessor: options.imageProcessor,
          cms: options.cms,
        }),
      );
      await app.register(probeRoutes(options, stub), { prefix: TEST_PREFIX });
      if (options.extraProbes !== undefined) {
        await app.register(options.extraProbes, { prefix: TEST_PREFIX });
      }
    },
  });
}
