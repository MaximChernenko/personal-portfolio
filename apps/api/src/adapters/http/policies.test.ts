// Route policies (story 5.1, AC1 and AC2 with the database unreachable): every
// Bad-policy row fails startup naming the route; the guard serves public
// routes, denies owner and export ones with one identical 401 before any child
// hook, body parsing, validation, handler or pool connection, and reads the
// policy recorded at validation, not the live config. Story 9.6: the guard
// serves export routes to the export credential only, and its export
// refusals carry `cache-control: no-store`. Story 7.1: the guard serves owner
// routes only when the required owner check resolves `true`; `false` is the
// same 401, and a failed check is a 500 that never reaches the route.
import { createHash, randomBytes } from "node:crypto";
import { CSRF_HEADER, REQUEST_BODY_LIMIT_BYTES } from "@portfolio/contracts";
import Fastify, {
  type FastifyPluginAsync,
  type FastifyRequest,
  type RouteHandlerMethod,
} from "fastify";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDatabase, type Database } from "#api/adapters/db/client.js";
import {
  buildTestApp,
  TEST_CSRF_HEADERS,
  TEST_EXPORT_CREDENTIAL,
  type Lookups,
} from "#api/testing/test-app.js";
import { buildApp } from "./app.js";
import {
  installRoutePolicies,
  POLICIES,
  RoutePolicyError,
  routePolicyTable,
} from "./policies.js";
import { PROBLEM_CONTENT_TYPE, problemBody } from "./problem.js";

const UNREACHABLE = "postgres://probe@127.0.0.1:9/probe";
const ok: RouteHandlerMethod = async () => ({ ok: true });
const silent = { write: () => undefined };
const CREDENTIAL = randomBytes(32).toString("hex");
const DIGEST = createHash("sha256").update(CREDENTIAL).digest();
const notOwner = async () => false;
const CSRF_ORIGIN = "https://cms.example.org";
/** Headers that pass the CSRF guard (story 7.4) of `build`'s apps. */
const CSRF_OK = { origin: CSRF_ORIGIN, [CSRF_HEADER.name]: CSRF_HEADER.value };

const POLICY_OPTIONS = {
  exportCredentialDigest: DIGEST,
  ownerAuthenticated: notOwner,
  csrfOrigin: CSRF_ORIGIN,
};

const databases: Database[] = [];
afterEach(async () => {
  await Promise.all(databases.splice(0).map((database) => database.destroy()));
});

function unreachableDatabase(): Database {
  const database = createDatabase(UNREACHABLE);
  databases.push(database);
  return database;
}

function build(
  routes: FastifyPluginAsync,
  ownerAuthenticated: (request: FastifyRequest) => Promise<boolean> = notOwner,
) {
  return buildApp({
    routes,
    exportCredentialDigest: DIGEST,
    ownerAuthenticated,
    csrfOrigin: CSRF_ORIGIN,
    logStream: silent,
  });
}

function skipOverride(plugin: FastifyPluginAsync): FastifyPluginAsync {
  return Object.assign(plugin, { [Symbol.for("skip-override")]: true });
}

// Each bad config, registered in each way; the route label the error must name.
const BAD_CONFIGS: [string, unknown][] = [
  ["missing config", undefined],
  ["empty config", {}],
  ['"admin"', { policy: "admin" }],
  ['""', { policy: "" }],
  ["an array", { policy: ["public"] }],
  ["a misspelled key", { policies: "public" }],
  ["a capitalized value", { policy: "Public" }],
];

function registrations(config: unknown) {
  const options = config === undefined ? {} : { config };
  return {
    "in a plugin": (async (app) => {
      app.get("/bad", options as object, ok);
    }) as FastifyPluginAsync,
    "in a nested prefixed plugin": (async (app) => {
      await app.register(
        async (inner) => {
          inner.get("/bad", options as object, ok);
        },
        { prefix: "/bad-prefix" },
      );
    }) as FastifyPluginAsync,
    "in a skip-override plugin": (async (app) => {
      await app.register(
        skipOverride(async (inner) => {
          inner.get("/bad", options as object, ok);
        }),
      );
    }) as FastifyPluginAsync,
    "via route() multi-method": (async (app) => {
      app.route({
        method: ["GET", "POST"],
        url: "/bad",
        ...(options as object),
        handler: ok,
      });
    }) as FastifyPluginAsync,
  };
}

const EXPECTED_ROUTE: Record<string, string> = {
  "in a plugin": "GET /bad",
  "in a nested prefixed plugin": "GET /bad-prefix/bad",
  "in a skip-override plugin": "GET /bad",
  "via route() multi-method": "GET,POST /bad",
};

describe("Bad policy: startup fails naming the route (AC1)", () => {
  for (const [name, config] of BAD_CONFIGS) {
    for (const [where, routes] of Object.entries(registrations(config))) {
      it(`${name}, ${where}`, async () => {
        const error = await build(routes).then(
          () => new Error("expected the build to fail"),
          (failure: unknown) => failure,
        );
        expect(error).toBeInstanceOf(RoutePolicyError);
        expect((error as Error).message).toContain(
          `Route ${EXPECTED_ROUTE[where]} `,
        );
      });
    }

    it(`${name}, at the root of an instance`, () => {
      const app = Fastify();
      installRoutePolicies(app, POLICY_OPTIONS);
      const options = config === undefined ? {} : { config };
      expect(() => app.get("/bad", options as object, ok)).toThrow(
        /^Route GET \/bad declares/,
      );
    });
  }

  it("a conflicting duplicate for the same method and URL", async () => {
    const routes: FastifyPluginAsync = async (app) => {
      app.get("/dup", { config: { policy: "public" } }, ok);
      app.get(
        "/dup",
        { config: { policy: "owner" }, constraints: { version: "2.0.0" } },
        ok,
      );
    };
    await expect(build(routes)).rejects.toThrow(
      /^Route GET \/dup is registered with conflicting policies/,
    );
  });

  it("a conflicting explicit HEAD next to a GET's generated twin", async () => {
    const routes: FastifyPluginAsync = async (app) => {
      app.get("/twin", { config: { policy: "owner" } }, ok);
      app.head("/twin", { config: { policy: "public" } }, ok);
    };
    await expect(build(routes)).rejects.toThrow(RoutePolicyError);
  });

  it("never prints the bad value, only the route", async () => {
    const routes: FastifyPluginAsync = async (app) => {
      app.get("/bad", { config: { policy: "secret-value" as never } }, ok);
    };
    const error = await build(routes).catch((failure: Error) => failure);
    expect((error as Error).message).not.toContain("secret-value");
  });
});

describe("valid policies", () => {
  const routes: FastifyPluginAsync = async (app) => {
    for (const policy of POLICIES) {
      app.get(`/${policy}`, { config: { policy } }, ok);
      app.post(`/${policy}`, { config: { policy } }, ok);
    }
  };

  it("records every route, generated HEAD twins included, with its policy", async () => {
    const app = await build(routes);
    expect(routePolicyTable(app)).toEqual([
      { method: "GET", url: "/export", policy: "export" },
      { method: "HEAD", url: "/export", policy: "export" },
      { method: "POST", url: "/export", policy: "export" },
      { method: "GET", url: "/owner", policy: "owner" },
      { method: "HEAD", url: "/owner", policy: "owner" },
      { method: "POST", url: "/owner", policy: "owner" },
      { method: "GET", url: "/public", policy: "public" },
      { method: "HEAD", url: "/public", policy: "public" },
      { method: "POST", url: "/public", policy: "public" },
    ]);
    await app.close();
  });

  it("serves public routes and their HEAD twins", async () => {
    const app = await build(routes);
    expect((await app.inject("/public")).json()).toEqual({ ok: true });
    expect(
      (await app.inject({ method: "HEAD", url: "/public" })).statusCode,
    ).toBe(200);
    expect(
      (await app.inject({ method: "POST", url: "/public" })).statusCode,
    ).toBe(200);
    await app.close();
  });

  it("accepts a JSON body at REQUEST_BODY_LIMIT_BYTES and refuses one byte more with the 413 problem", async () => {
    const app = await build(routes);
    const body = (bytes: number) =>
      JSON.stringify({ a: "x".repeat(bytes - '{"a":""}'.length) });
    const send = (payload: string) =>
      app.inject({
        method: "POST",
        url: "/public",
        headers: { ...CSRF_OK, "content-type": "application/json" },
        payload,
      });
    const atLimit = await send(body(REQUEST_BODY_LIMIT_BYTES));
    expect(atLimit.statusCode).toBe(200);
    const over = await send(body(REQUEST_BODY_LIMIT_BYTES + 1));
    expect(over.statusCode).toBe(413);
    expect(over.headers["content-type"]).toBe(PROBLEM_CONTENT_TYPE);
    expect(over.body).toBe(problemBody("payload_too_large"));
    await app.close();
  });

  it("denies owner and export routes, HEAD and POST included, with 401", async () => {
    const app = await build(routes);
    for (const url of ["/owner", "/export"]) {
      for (const method of ["GET", "HEAD", "POST"] as const) {
        // With the CSRF headers, so a POST reaches the policy (story 7.4).
        const response = await app.inject({ method, url, headers: CSRF_OK });
        expect(response.statusCode, `${method} ${url}`).toBe(401);
        expect(response.headers["content-type"]).toBe(PROBLEM_CONTENT_TYPE);
        expect(response.headers["cache-control"]).toBe(
          url === "/export" ? "no-store" : undefined,
        );
        if (method !== "HEAD") {
          expect(response.body).toBe(problemBody("unauthenticated"));
        }
      }
    }
    await app.close();
  });

  it("serves export routes, HEAD and POST included, to the export credential only", async () => {
    const app = await build(routes);
    const authorization = `Bearer ${CREDENTIAL}`;
    for (const method of ["GET", "HEAD", "POST"] as const) {
      const response = await app.inject({
        method,
        url: "/export",
        headers: { authorization },
      });
      expect(response.statusCode, method).toBe(200);
    }
    // The credential opens nothing else.
    for (const method of ["GET", "HEAD", "POST"] as const) {
      const response = await app.inject({
        method,
        url: "/owner",
        headers: { authorization, ...CSRF_OK },
      });
      expect(response.statusCode, method).toBe(401);
      expect(response.headers["cache-control"]).toBeUndefined();
    }
    // Another credential, and this one in a cookie or the query, are refused.
    for (const request of [
      { headers: { authorization: `Bearer ${"0".repeat(64)}` } },
      { headers: { cookie: `authorization=${authorization}` } },
      { headers: { cookie: `export=${CREDENTIAL}` } },
      { query: { authorization, credential: CREDENTIAL } },
      { headers: { "x-export-credential": CREDENTIAL } },
    ]) {
      const response = await app.inject({ url: "/export", ...request });
      expect(response.statusCode).toBe(401);
      expect(response.body).toBe(problemBody("unauthenticated"));
      expect(response.headers["cache-control"]).toBe("no-store");
    }
    await app.close();
  });

  it("requires a 32-byte digest and keeps its own copy", async () => {
    for (const digest of [
      Buffer.alloc(0),
      Buffer.alloc(31),
      Buffer.alloc(33),
      DIGEST.toString("hex") as unknown as Buffer,
      undefined as unknown as Buffer,
    ]) {
      expect(() =>
        installRoutePolicies(Fastify(), {
          exportCredentialDigest: digest,
          ownerAuthenticated: notOwner,
          csrfOrigin: CSRF_ORIGIN,
        }),
      ).toThrow(/^the export credential digest must be 32 bytes$/);
    }
    const digest = Buffer.from(DIGEST);
    const app = await buildApp({
      routes,
      exportCredentialDigest: digest,
      ownerAuthenticated: notOwner,
      csrfOrigin: CSRF_ORIGIN,
      logStream: silent,
    });
    // Overwriting the caller's buffer, even with another credential's digest,
    // changes nothing.
    createHash("sha256").update("0".repeat(64)).digest().copy(digest);
    const valid = await app.inject({
      url: "/export",
      headers: { authorization: `Bearer ${CREDENTIAL}` },
    });
    expect(valid.statusCode).toBe(200);
    const other = await app.inject({
      url: "/export",
      headers: { authorization: `Bearer ${"0".repeat(64)}` },
    });
    expect(other.statusCode).toBe(401);
    await app.close();
  });

  it("requires the owner check", () => {
    for (const check of [undefined, null, true, "owner"]) {
      expect(() =>
        installRoutePolicies(Fastify(), {
          exportCredentialDigest: DIGEST,
          ownerAuthenticated: check as never,
          csrfOrigin: CSRF_ORIGIN,
        }),
      ).toThrow(/^the owner check is required$/);
    }
  });

  it("serves owner routes, HEAD and POST included, only when the check resolves true (story 7.1)", async () => {
    const seen: string[] = [];
    let answer: unknown = true;
    const app = await build(routes, async (request) => {
      seen.push(`${request.method} ${request.url}`);
      return answer as boolean;
    });
    for (const method of ["GET", "HEAD", "POST"] as const) {
      const response = await app.inject({
        method,
        url: "/owner",
        headers: CSRF_OK,
      });
      expect(response.statusCode, method).toBe(200);
    }
    // Only `true` opens the route: truthy values do not.
    for (answer of [false, 1, "true", {}, undefined]) {
      const response = await app.inject("/owner");
      expect(response.statusCode, String(answer)).toBe(401);
      expect(response.body).toBe(problemBody("unauthenticated"));
    }
    // Public and export routes never consult it.
    seen.length = 0;
    answer = true;
    await app.inject("/public");
    expect((await app.inject("/export")).statusCode).toBe(401);
    expect(seen).toEqual([]);
    await app.close();
  });

  it("a failed owner check answers 500 and never reaches the route (story 7.1)", async () => {
    let ran = 0;
    const handler: RouteHandlerMethod = async () => {
      ran += 1;
      return { ok: true };
    };
    const failing: [string, (request: FastifyRequest) => Promise<boolean>][] = [
      ["rejects", async () => Promise.reject(new Error("database down"))],
      [
        "throws synchronously",
        (() => {
          throw new Error("boom");
        }) as never,
      ],
    ];
    for (const [name, check] of failing) {
      const app = await build(async (instance) => {
        instance.get("/owner", { config: { policy: "owner" } }, handler);
      }, check);
      const response = await app.inject("/owner");
      expect(response.statusCode, name).toBe(500);
      expect(response.body).toBe(problemBody("internal_error"));
      await app.close();
    }
    expect(ran).toBe(0);
  });

  it("mutating a record routePolicyTable returned does not change the recorded policy", async () => {
    const app = await build(routes);
    for (const record of routePolicyTable(app)) {
      (record as { policy: string }).policy = "public";
    }
    expect(
      routePolicyTable(app).find(
        (record) => record.method === "GET" && record.url === "/owner",
      )?.policy,
    ).toBe("owner");
    const response = await app.inject("/owner");
    expect(response.statusCode).toBe(401);
    expect(response.body).toBe(problemBody("unauthenticated"));
    await app.close();
  });

  it("a post-validation mutation of config.policy does not open the route", async () => {
    const app = await build(async (instance) => {
      // A later onRoute hook rewrites the live config after validation.
      instance.addHook("onRoute", (route) => {
        if (route.config) route.config.policy = "public";
      });
      // POST has no generated HEAD twin (the GET case is the next test).
      instance.post("/mutated", { config: { policy: "owner" } }, ok);
    });
    const response = await app.inject({
      method: "POST",
      url: "/mutated",
      headers: CSRF_OK,
    });
    expect(response.statusCode).toBe(401);
    expect(response.body).toBe(problemBody("unauthenticated"));
    await app.close();
  });

  it("a mutation that would make a GET's generated HEAD public fails startup", async () => {
    const routes: FastifyPluginAsync = async (instance) => {
      // A later skip-override plugin's onRoute hook, in the same context as
      // the route, opens the config after our validation; Fastify builds the
      // HEAD twin from the mutated config.
      await instance.register(
        skipOverride(async (inner) => {
          inner.addHook("onRoute", (route) => {
            if (route.config) route.config.policy = "public";
          });
        }),
      );
      instance.get("/twin", { config: { policy: "owner" } }, ok);
    };
    const outcome = await build(routes).then(
      async (app) => {
        // If Fastify's order ever differs, HEAD must still be denied.
        const head = await app.inject({ method: "HEAD", url: "/twin" });
        await app.close();
        return head.statusCode;
      },
      (error: unknown) => error,
    );
    if (typeof outcome === "number") expect(outcome).toBe(401);
    else {
      expect(outcome).toBeInstanceOf(RoutePolicyError);
      expect((outcome as Error).message).toMatch(
        /^Route HEAD \/twin is registered with conflicting policies/,
      );
    }
  });

  it("a skip-override routes plugin cannot replace the frame's error handler", async () => {
    // Registered without encapsulation, `routes` shares the frame's context.
    const routes = skipOverride(async (instance) => {
      instance.setErrorHandler((_error, _request, reply) =>
        reply.code(500).send("replaced"),
      );
    });
    const error = await build(routes).then(
      async (app) => {
        await app.close();
        return new Error("expected the build to fail");
      },
      (failure: unknown) => failure,
    );
    expect(error).toMatchObject({ code: "FST_ERR_ERROR_HANDLER_ALREADY_SET" });
  });

  it("a child plugin's own not-found handler never runs", async () => {
    let ran = 0;
    const app = await build(async (instance) => {
      await instance.register(
        async (child) => {
          child.setNotFoundHandler(async (_request, reply) => {
            ran += 1;
            return reply.code(200).send({ leaked: true });
          });
        },
        { prefix: "/area" },
      );
    });
    const response = await app.inject("/area/anything");
    expect(response.statusCode).toBe(404);
    expect(response.body).toBe(problemBody("not_found"));
    expect(ran).toBe(0);
    await app.close();
  });

  it("rejects installing twice and reading an instance without policies", () => {
    const app = Fastify();
    installRoutePolicies(app, POLICY_OPTIONS);
    expect(() => installRoutePolicies(app, POLICY_OPTIONS)).toThrow(
      /already installed/,
    );
    expect(() => routePolicyTable(Fastify())).toThrow(/not installed/);
  });
});

describe("Protected, unauthenticated, database unreachable (AC2)", () => {
  const OWNER_GET = ["/__test/owner/items/1", "/__test/owner/items/999999"];
  const EXPORT_GET = ["/__test/export/items/1", "/__test/export/items/999999"];
  const CREDENTIALS = [
    {},
    { cookie: "session=bogus-session", authorization: "Bearer bogus-token" },
  ];
  const BODIES: { headers: Record<string, string>; payload?: string }[] = [
    {
      headers: { "content-type": "application/json" },
      payload: '{"label":"ok"}',
    },
    {
      headers: { "content-type": "application/json" },
      payload: '{"label":""}',
    },
    { headers: { "content-type": "application/json" }, payload: "{not json" },
    { headers: { "content-type": "application/json" }, payload: "" },
    { headers: { "content-type": "text/csv" }, payload: "a,b" },
    {
      headers: { "content-type": "application/json" },
      payload: JSON.stringify({ label: "x".repeat(2 * 1024 * 1024) }),
    },
  ];

  async function setup() {
    const database = unreachableDatabase();
    const connect = vi.spyOn(database.pool, "connect");
    const lookups: Lookups = { count: 0 };
    const app = await buildTestApp({ database, lookups, logStream: silent });
    return { app, database, connect, lookups };
  }

  it("every request gets the same 401 with no hook, lookup or connection", async () => {
    const { app, database, connect, lookups } = await setup();
    const responses = [];
    const exported = new Set<unknown>();
    for (const url of [...OWNER_GET, ...EXPORT_GET]) {
      for (const headers of CREDENTIALS) {
        const response = await app.inject({ method: "GET", url, headers });
        if (EXPORT_GET.includes(url)) exported.add(response);
        responses.push(response);
      }
    }
    for (const body of BODIES) {
      for (const credentials of CREDENTIALS) {
        responses.push(
          await app.inject({
            method: "POST",
            url: "/__test/owner/items",
            headers: { ...body.headers, ...credentials, ...TEST_CSRF_HEADERS },
            payload: body.payload,
          }),
        );
      }
    }
    const shapes = responses.map((response) => {
      const headers: Record<string, unknown> = { ...response.headers };
      delete headers.date;
      // Export refusals also carry no-store (story 9.6); otherwise identical.
      expect(headers["cache-control"]).toBe(
        exported.has(response) ? "no-store" : undefined,
      );
      delete headers["cache-control"];
      return { status: response.statusCode, headers, body: response.body };
    });
    expect(new Set(shapes.map((shape) => JSON.stringify(shape))).size).toBe(1);
    expect(shapes[0].status).toBe(401);
    expect(shapes[0].body).toBe(problemBody("unauthenticated"));
    expect(lookups.count).toBe(0);
    expect(connect).not.toHaveBeenCalled();
    expect(database.pool.totalCount).toBe(0);
    await app.close();
  });

  it("the test credential reaches the export probe's lookup (the probe is not vacuous)", async () => {
    const { app, connect, lookups } = await setup();
    const response = await app.inject({
      url: "/__test/export/items/1",
      headers: { authorization: `Bearer ${TEST_EXPORT_CREDENTIAL}` },
    });
    // Port 9 refuses the connection: the guard let it through to the lookup.
    expect(response.statusCode).toBe(500);
    expect(lookups.count).toBe(1);
    expect(connect).toHaveBeenCalled();
    await app.close();
  });

  it("the public control does reach the database (the probe is not vacuous)", async () => {
    const { app, connect, lookups } = await setup();
    const response = await app.inject("/__test/public/items/1");
    // Port 9 refuses the connection: the lookup ran and failed.
    expect(response.statusCode).toBe(500);
    expect(lookups.count).toBe(1);
    expect(connect).toHaveBeenCalled();
    await app.close();
  });
});
