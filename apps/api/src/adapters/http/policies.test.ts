// Route policies (story 5.1, AC1 and AC2 with the database unreachable): every
// Bad-policy row fails startup naming the route; the guard serves public
// routes, denies owner and export ones with one identical 401 before any child
// hook, body parsing, validation, handler or pool connection, and reads the
// policy recorded at validation, not the live config.
import Fastify, {
  type FastifyPluginAsync,
  type RouteHandlerMethod,
} from "fastify";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDatabase, type Database } from "#api/adapters/db/client.js";
import { buildTestApp, type Lookups } from "#api/testing/test-app.js";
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

const databases: Database[] = [];
afterEach(async () => {
  await Promise.all(databases.splice(0).map((database) => database.destroy()));
});

function unreachableDatabase(): Database {
  const database = createDatabase(UNREACHABLE);
  databases.push(database);
  return database;
}

function build(routes: FastifyPluginAsync) {
  return buildApp({ routes, logStream: silent });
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
      installRoutePolicies(app);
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

  it("denies owner and export routes, HEAD and POST included, with 401", async () => {
    const app = await build(routes);
    for (const url of ["/owner", "/export"]) {
      for (const method of ["GET", "HEAD", "POST"] as const) {
        const response = await app.inject({ method, url });
        expect(response.statusCode, `${method} ${url}`).toBe(401);
        expect(response.headers["content-type"]).toBe(PROBLEM_CONTENT_TYPE);
        if (method !== "HEAD") {
          expect(response.body).toBe(problemBody("unauthenticated"));
        }
      }
    }
    await app.close();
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
    const response = await app.inject({ method: "POST", url: "/mutated" });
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
    installRoutePolicies(app);
    expect(() => installRoutePolicies(app)).toThrow(/already installed/);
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
    for (const url of [...OWNER_GET, ...EXPORT_GET]) {
      for (const headers of CREDENTIALS) {
        responses.push(await app.inject({ method: "GET", url, headers }));
      }
    }
    for (const body of BODIES) {
      for (const credentials of CREDENTIALS) {
        responses.push(
          await app.inject({
            method: "POST",
            url: "/__test/owner/items",
            headers: { ...body.headers, ...credentials },
            payload: body.payload,
          }),
        );
      }
    }
    const shapes = responses.map((response) => {
      const headers: Record<string, unknown> = { ...response.headers };
      delete headers.date;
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
