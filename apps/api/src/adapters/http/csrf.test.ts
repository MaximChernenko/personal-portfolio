// The CSRF guard (story 7.4; AD-14, Owner Decision 1): which requests it
// covers, each negative of its rule, the legitimate pass, and its place in
// the route guard: before the owner check, before body parsing and the route,
// and never a grant.
import { createHash, randomBytes } from "node:crypto";
import { CSRF_HEADER } from "@portfolio/contracts";
import type { FastifyPluginAsync } from "fastify";
import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { csrfAllowed, csrfGuarded, CSRF_PUBLIC_PREFIX } from "./csrf.js";
import { problemBody } from "./problem.js";

const ORIGIN = "https://cms.example.org";
const CREDENTIAL = randomBytes(32).toString("hex");
const DIGEST = createHash("sha256").update(CREDENTIAL).digest();
const PASS = { origin: ORIGIN, [CSRF_HEADER.name]: CSRF_HEADER.value };

/** Each negative of the rule, as the headers of an otherwise legitimate request. */
const NEGATIVES: [string, Record<string, string>][] = [
  ["a foreign Origin", { ...PASS, origin: "https://evil.example" }],
  ["a sibling-subdomain Origin", { ...PASS, origin: "https://x.example.org" }],
  ["the origin with a trailing slash", { ...PASS, origin: `${ORIGIN}/` }],
  ["the origin over http", { ...PASS, origin: "http://cms.example.org" }],
  ["a null Origin", { ...PASS, origin: "null" }],
  ["a missing Origin", { [CSRF_HEADER.name]: CSRF_HEADER.value }],
  ["Sec-Fetch-Site: cross-site", { ...PASS, "sec-fetch-site": "cross-site" }],
  [
    "Sec-Fetch-Site: Cross-Site (any case)",
    { ...PASS, "sec-fetch-site": "Cross-Site" },
  ],
  [
    "a repeated Sec-Fetch-Site with a cross-site part (joined by Node)",
    { ...PASS, "sec-fetch-site": "same-origin, cross-site" },
  ],
  ["a missing custom header", { origin: ORIGIN }],
  ["an empty custom header", { ...PASS, [CSRF_HEADER.name]: "" }],
  ["another custom header value", { ...PASS, [CSRF_HEADER.name]: "0" }],
];

describe("csrfGuarded", () => {
  it.each([
    ["POST", "owner", "/api/projects", true],
    ["PUT", "owner", "/api/projects/:id", true],
    ["PATCH", "owner", "/api/projects/:id", true],
    ["DELETE", "owner", "/api/projects/:id", true],
    ["post", "owner", "/api/projects", true],
    ["POST", "public", "/api/auth/sign-in/email", true],
    ["POST", "public", "/api/auth/sign-out", true],
    ["GET", "owner", "/api/projects", false],
    ["HEAD", "owner", "/api/projects", false],
    ["GET", "public", "/api/auth/get-session", false],
    ["POST", "export", "/api/export", false],
    ["GET", "export", "/api/export", false],
    ["POST", "public", "/__test/public/validate", false],
    ["POST", "public", "/api/authx", false],
  ])("%s on a %s route %s: %s", (method, policy, url, guarded) => {
    expect(csrfGuarded(method, { policy, url })).toBe(guarded);
  });

  it("covers every auth route under the mount", () => {
    expect(CSRF_PUBLIC_PREFIX).toBe("/api/auth/");
  });
});

describe("csrfAllowed", () => {
  it("passes the CMS's own request, with or without same-origin Fetch Metadata", () => {
    expect(csrfAllowed(PASS, ORIGIN)).toBe(true);
    for (const site of ["same-origin", "same-site", "none"]) {
      expect(csrfAllowed({ ...PASS, "sec-fetch-site": site }, ORIGIN)).toBe(
        true,
      );
    }
  });

  it.each(NEGATIVES)("refuses %s", (_name, headers) => {
    expect(csrfAllowed(headers, ORIGIN)).toBe(false);
  });

  it("refuses a repeated Origin or custom header (joined by Node)", () => {
    expect(
      csrfAllowed({ ...PASS, origin: `${ORIGIN}, ${ORIGIN}` }, ORIGIN),
    ).toBe(false);
    expect(csrfAllowed({ ...PASS, [CSRF_HEADER.name]: "1, 1" }, ORIGIN)).toBe(
      false,
    );
  });
});

describe("the guard in the route guard", () => {
  async function build() {
    const seen = { owner: 0, handler: 0, parsed: 0 };
    const routes: FastifyPluginAsync = async (app) => {
      app.addHook("preValidation", async () => {
        seen.parsed += 1;
      });
      const handler = async () => {
        seen.handler += 1;
        return { ok: true };
      };
      app.post("/api/projects", { config: { policy: "owner" } }, handler);
      app.put("/api/projects/:id", { config: { policy: "owner" } }, handler);
      app.get("/api/projects", { config: { policy: "owner" } }, handler);
      app.post(
        "/api/auth/sign-in/email",
        { config: { policy: "public" } },
        handler,
      );
      app.get(
        "/api/auth/get-session",
        { config: { policy: "public" } },
        handler,
      );
      app.post("/api/public", { config: { policy: "public" } }, handler);
      app.post("/api/export", { config: { policy: "export" } }, handler);
    };
    const app = await buildApp({
      routes,
      exportCredentialDigest: DIGEST,
      ownerAuthenticated: async () => {
        seen.owner += 1;
        return true;
      },
      csrfOrigin: ORIGIN,
      logStream: { write: () => undefined },
    });
    return { app, seen };
  }

  it.each(NEGATIVES)(
    "%s: 403 forbidden on an owner mutation and on sign-in, before the owner check, the body and the route",
    async (_name, headers) => {
      const { app, seen } = await build();
      for (const [method, url] of [
        ["POST", "/api/projects"],
        ["PUT", "/api/projects/1"],
        ["POST", "/api/auth/sign-in/email"],
      ] as const) {
        const response = await app.inject({
          method,
          url,
          headers: { ...headers, "content-type": "application/json" },
          payload: "{}",
        });
        expect(response.statusCode, `${method} ${url}`).toBe(403);
        expect(response.body).toBe(problemBody("forbidden"));
      }
      expect(seen).toEqual({ owner: 0, handler: 0, parsed: 0 });
      await app.close();
    },
  );

  it("a bodyless POST is refused too", async () => {
    const { app, seen } = await build();
    const response = await app.inject({
      method: "POST",
      url: "/api/projects",
      headers: { origin: ORIGIN },
    });
    expect(response.statusCode).toBe(403);
    expect(seen.owner).toBe(0);
    await app.close();
  });

  it("the legitimate request passes the guard and still meets its policy", async () => {
    const { app, seen } = await build();
    for (const [method, url] of [
      ["POST", "/api/projects"],
      ["PUT", "/api/projects/1"],
      ["POST", "/api/auth/sign-in/email"],
    ] as const) {
      const response = await app.inject({
        method,
        url,
        headers: { ...PASS, "content-type": "application/json" },
        payload: "{}",
      });
      expect(response.statusCode, `${method} ${url}`).toBe(200);
    }
    // The owner check ran for both owner mutations: passing grants nothing.
    expect(seen.owner).toBe(2);
    await app.close();
  });

  it("passing the guard is no grant: an owner mutation without a session is still 401", async () => {
    const app = await buildApp({
      routes: async (instance) => {
        instance.post("/api/projects", { config: { policy: "owner" } }, () => ({
          ok: true,
        }));
      },
      exportCredentialDigest: DIGEST,
      ownerAuthenticated: async () => false,
      csrfOrigin: ORIGIN,
      logStream: { write: () => undefined },
    });
    const response = await app.inject({
      method: "POST",
      url: "/api/projects",
      headers: PASS,
    });
    expect(response.statusCode).toBe(401);
    expect(response.body).toBe(problemBody("unauthenticated"));
    await app.close();
  });

  it("exempt: GET and HEAD, public routes outside the auth mount, and export routes", async () => {
    const { app, seen } = await build();
    const foreign = {
      origin: "https://evil.example",
      "sec-fetch-site": "cross-site",
    };
    expect(
      (await app.inject({ url: "/api/projects", headers: foreign })).statusCode,
    ).toBe(200);
    expect(
      (
        await app.inject({
          method: "HEAD",
          url: "/api/projects",
          headers: foreign,
        })
      ).statusCode,
    ).toBe(200);
    expect(
      (await app.inject({ url: "/api/auth/get-session", headers: foreign }))
        .statusCode,
    ).toBe(200);
    expect(
      (
        await app.inject({
          method: "POST",
          url: "/api/public",
          headers: foreign,
        })
      ).statusCode,
    ).toBe(200);
    const exported = await app.inject({
      method: "POST",
      url: "/api/export",
      headers: { ...foreign, authorization: `Bearer ${CREDENTIAL}` },
    });
    expect(exported.statusCode).toBe(200);
    expect(seen.owner).toBe(2);
    await app.close();
  });

  it("unmatched requests stay 404, whatever their headers", async () => {
    const { app } = await build();
    const response = await app.inject({ method: "POST", url: "/api/nope" });
    expect(response.statusCode).toBe(404);
    await app.close();
  });

  it("requires the CSRF origin", async () => {
    await expect(
      buildApp({
        routes: async () => undefined,
        exportCredentialDigest: DIGEST,
        ownerAuthenticated: async () => false,
        csrfOrigin: "",
        logStream: { write: () => undefined },
      }),
    ).rejects.toThrow(/^the CSRF origin is required$/);
  });
});
