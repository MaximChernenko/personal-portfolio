// The staging smoke checks (story 4.1) against a fake fetch: a deployment
// that answers as the API image does passes, and each deviation fails the
// check it belongs to, by name. The real run is the main pipeline's
// staging-smoke job; the local run is `docker run` plus `--allow-http`.
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { REQUIRED_HEADERS, runSmoke } from "./staging-smoke.mjs";

const BASE = "https://api.example.test";
const HEADERS = {
  ...REQUIRED_HEADERS,
  "content-security-policy":
    "base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
};
const PROBLEM = "application/problem+json; charset=utf-8";

/** What a healthy deployment answers, keyed by URL. */
function healthy() {
  return {
    [`${BASE}/`]: { status: 200, type: "text/html; charset=utf-8" },
    [`${BASE}/api/health`]: {
      status: 200,
      type: "application/json; charset=utf-8",
      body: '{"status":"ok"}',
    },
    [`${BASE}/nope`]: { status: 404, type: PROBLEM },
    [`${BASE}/api/nope`]: { status: 404, type: PROBLEM },
    [`${BASE}/api/projects`]: { status: 401, type: PROBLEM },
    [`${BASE}/api/export`]: { status: 401, type: PROBLEM },
    ["http://api.example.test/"]: {
      status: 302,
      headers: { location: `${BASE}/` },
    },
  };
}

/** A fetch that answers from `routes`; unknown URLs throw like a network error. */
function fakeFetch(routes, seen = []) {
  return async (url, init) => {
    seen.push({ url: String(url), init });
    const route = routes[String(url)];
    if (route === undefined) throw new TypeError("fetch failed");
    const headers = new Headers(route.plain ? {} : HEADERS);
    if (route.type) headers.set("content-type", route.type);
    for (const [name, value] of Object.entries(route.headers ?? {})) {
      if (value === null) headers.delete(name);
      else headers.set(name, value);
    }
    return new Response(route.body ?? "body", {
      status: route.status,
      headers,
    });
  };
}

const failures = (results) =>
  results.filter((r) => r.problems.length > 0).map((r) => r.name);

describe("runSmoke", () => {
  it("passes a healthy deployment, every request without credentials or redirects followed", async () => {
    const seen = [];
    const results = await runSmoke(BASE, { fetch: fakeFetch(healthy(), seen) });
    expect(failures(results)).toEqual([]);
    expect(results.map((r) => r.name)).toEqual([
      "CMS shell",
      "health",
      "unknown path",
      "unknown API path",
      "owner route without a credential",
      "export route without a credential",
      "HTTP redirects to HTTPS",
    ]);
    for (const { init } of seen) {
      expect(init.redirect).toBe("manual");
      expect(init.headers).toBeUndefined();
      expect(init.credentials).toBeUndefined();
    }
  });

  it.each([
    ["/", { status: 500, type: "text/html" }, "CMS shell"],
    ["/", { status: 200, type: "application/json" }, "CMS shell"],
    [
      "/api/health",
      {
        status: 200,
        type: "application/json",
        body: '{"status":"ok","db":"up"}',
      },
      "health",
    ],
    ["/nope", { status: 200, type: "text/html" }, "unknown path"],
    [
      "/api/nope",
      { status: 404, type: "application/json" },
      "unknown API path",
    ],
    [
      "/api/projects",
      { status: 200, type: PROBLEM },
      "owner route without a credential",
    ],
    [
      "/api/export",
      { status: 403, type: PROBLEM },
      "export route without a credential",
    ],
    [
      "/api/export",
      { status: 401, type: PROBLEM, plain: true },
      "export route without a credential",
    ],
  ])("fails %s answering %j as %s", async (path, route, name) => {
    const routes = { ...healthy(), [`${BASE}${path}`]: route };
    const results = await runSmoke(BASE, { fetch: fakeFetch(routes) });
    expect(failures(results)).toEqual([name]);
  });

  it.each(Object.keys(HEADERS))(
    "fails every check without %s",
    async (header) => {
      const routes = healthy();
      for (const route of Object.values(routes)) {
        route.headers = { ...route.headers, [header]: null };
      }
      const results = await runSmoke(BASE, { fetch: fakeFetch(routes) });
      expect(failures(results)).toEqual(
        results
          .map((r) => r.name)
          .filter((n) => n !== "HTTP redirects to HTTPS"),
      );
    },
  );

  it("fails a weaker HSTS or a CSP without frame-ancestors 'none'", async () => {
    for (const headers of [
      { "strict-transport-security": "max-age=300" },
      { "content-security-policy": "frame-ancestors 'self'" },
      { "x-robots-tag": "noindex" },
    ]) {
      const routes = {
        ...healthy(),
        [`${BASE}/`]: { status: 200, type: "text/html", headers },
      };
      const results = await runSmoke(BASE, { fetch: fakeFetch(routes) });
      expect(failures(results), JSON.stringify(headers)).toEqual(["CMS shell"]);
    }
  });

  it.each([
    [{ status: 200 }],
    [{ status: 302, headers: { location: "http://api.example.test/" } }],
    [{ status: 301, headers: { location: "https://elsewhere.example/" } }],
    [{ status: 302, headers: { location: null } }],
  ])("fails the redirect check for %j", async (route) => {
    const routes = { ...healthy(), ["http://api.example.test/"]: route };
    const results = await runSmoke(BASE, { fetch: fakeFetch(routes) });
    expect(failures(results)).toEqual(["HTTP redirects to HTTPS"]);
  });

  it("reports a request error as a failure of its check", async () => {
    const routes = healthy();
    delete routes[`${BASE}/api/health`];
    const results = await runSmoke(BASE, { fetch: fakeFetch(routes) });
    expect(failures(results)).toEqual(["health"]);
    expect(results[1].problems).toEqual(["request failed (TypeError)"]);
  });

  it("accepts http:// only with allowHttp, and then skips the redirect check", async () => {
    await expect(
      runSmoke("http://127.0.0.1:8080", { fetch: fakeFetch({}) }),
    ).rejects.toThrow("must be https://");
    const local = Object.fromEntries(
      Object.entries(healthy())
        .filter(([url]) => url.startsWith(BASE))
        .map(([url, route]) => [
          url.replace(BASE, "http://127.0.0.1:8080"),
          route,
        ]),
    );
    const results = await runSmoke("http://127.0.0.1:8080", {
      allowHttp: true,
      fetch: fakeFetch(local),
    });
    expect(failures(results)).toEqual([]);
    expect(results.map((r) => r.name)).not.toContain("HTTP redirects to HTTPS");
  });

  it.each([
    "https://u:p@api.example.test",
    "https://api.example.test/x",
    "https://api.example.test/?q=1",
    "ftp://api.example.test",
  ])("refuses the base URL %s", async (base) => {
    await expect(
      runSmoke(base, { fetch: fakeFetch(healthy()) }),
    ).rejects.toThrow();
  });
});

describe("the CLI", () => {
  it("exits 2 with usage when no URL is given", () => {
    let status = 0;
    try {
      execFileSync("node", ["tooling/staging-smoke.mjs"], { stdio: "pipe" });
    } catch (error) {
      status = error.status;
    }
    expect(status).toBe(2);
  });

  it("exits 1 naming the failed checks when nothing answers", () => {
    let result;
    try {
      execFileSync(
        "node",
        ["tooling/staging-smoke.mjs", "--allow-http", "http://127.0.0.1:9"],
        { stdio: "pipe" },
      );
    } catch (error) {
      result = error;
    }
    expect(result.status).toBe(1);
    expect(String(result.stderr)).toContain(
      "Smoke checks failed: CMS shell, health,",
    );
  });
});
