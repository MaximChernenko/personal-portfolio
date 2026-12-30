import { describe, expect, it } from "vitest";
import {
  BundleCheckError,
  checkGraph,
  classifyOrigin,
  formatViolation,
  moduleOrigin,
  parseGraph,
} from "./check-public-bundle.mjs";

const pkg = (name, file = "index.js") =>
  `[project]/node_modules/.pnpm/${name.replace("/", "+")}@1.0.0/node_modules/${name}/${file}`;
const client = (modulePath) => `${modulePath} [app-client] (ecmascript)`;

const NEXT = client(pkg("next", "dist/client/app-index.js"));
const PAGE = client("[project]/apps/site/app/leaf.tsx");

// A synthetic graph: one route whose browser output holds `outputModules`;
// `deps` maps an ident to its sync dependencies.
function graph({
  outputModules = [NEXT, PAGE],
  deps = {},
  parts = [],
  routes = ["/"],
  schema = 1,
} = {}) {
  const idents = new Set([
    ...outputModules,
    ...Object.keys(deps),
    ...Object.values(deps).flat(),
  ]);
  return [
    { type: "meta", schema_version: schema },
    ...[...idents].map((ident) => ({
      type: "module",
      ident,
      path: ident.split(" ")[0],
      dependencies: { sync: deps[ident] ?? [], async: [], traced: [] },
    })),
    ...routes.map((route) => ({ type: "route", route, entries: [] })),
    ...routes.map((route) => ({
      type: "output",
      route,
      filename: "[client-fs]/_next/static/chunks/a.js",
      modules: outputModules,
    })),
    {
      type: "output",
      route: "/",
      filename: "[output]/apps/site/.next/server/chunks/ssr/a.js",
      modules: [`${pkg("pg")} [app-ssr] (ecmascript)`],
    },
    ...parts.map((source_path) => ({
      type: "part",
      route: "/",
      filename: "[client-fs]/_next/static/chunks/a.js",
      source_path,
    })),
  ];
}

const violations = (options) => checkGraph(graph(options)).violations;

describe("checkGraph", () => {
  it("passes a clean graph, ignoring server output", () => {
    const result = checkGraph(graph());
    expect(result.violations).toEqual([]);
    expect(result.origins).toEqual(["apps/site/", "next"]);
  });

  it("accepts meta route counts that match the route records", () => {
    const [, ...rest] = graph();
    const meta = {
      type: "meta",
      schema_version: 1,
      route_count: 1,
      selected_routes: 1,
    };
    expect(checkGraph([meta, ...rest]).violations).toEqual([]);
  });

  it("allows the browser allowlist and next's Turbopack runtime", () => {
    const allowed = [
      "react",
      "react-dom",
      "scheduler",
      "@swc/helpers",
      "clsx",
    ].map((name) => client(pkg(name)));
    const css = client("[project]/packages/public-ui/src/styles/base.css");
    expect(
      violations({
        outputModules: [NEXT, PAGE, css, ...allowed],
        parts: ["[turbopack]/browser/runtime/base/runtime-base.ts"],
      }),
    ).toEqual([]);
  });

  it.each([
    ["apps/cms/", client("[project]/apps/cms/app/page.tsx")],
    ["apps/api/", client("[project]/apps/api/src/server.ts")],
    ["pg", client(pkg("pg"))],
    ["pg-protocol", client(pkg("pg-protocol"))],
    ["kysely", client(pkg("kysely"))],
    ["fastify", client(pkg("fastify"))],
    ["@fastify/cors", client(pkg("@fastify/cors"))],
    ["better-auth", client(pkg("better-auth"))],
    ["@better-auth/core", client(pkg("@better-auth/core"))],
    ["@tiptap/core", client(pkg("@tiptap/core"))],
    ["pdfjs-dist", client(pkg("pdfjs-dist", "legacy/build/pdf.mjs"))],
    ["prosemirror-model", client(pkg("prosemirror-model"))],
    ["node:fs", "[externals]/node:fs [external] (node:fs, cjs)"],
  ])("forbids %s, through an intermediate file", (origin, denied) => {
    const bridge = client("[project]/apps/site/app/bridge.ts");
    const [violation] = violations({
      deps: { [PAGE]: [bridge], [bridge]: [denied] },
    });
    expect(violation).toMatchObject({
      status: "forbidden",
      origin,
      routes: ["/"],
      chain: [
        "apps/site/app/leaf.tsx",
        "apps/site/app/bridge.ts",
        expect.any(String),
      ],
    });
    expect(formatViolation(violation)).toMatch(
      new RegExp(`^${origin} is forbidden.*cannot override`),
    );
  });

  it("forbids a deny-listed package even if it were allowlisted", () => {
    // The allowlist is checked after the deny list.
    expect(classifyOrigin({ package: "pg", label: "pg" }).status).toBe(
      "forbidden",
    );
    expect(
      classifyOrigin({ workspace: "apps/cms/", label: "apps/cms/" }).status,
    ).toBe("forbidden");
  });

  it("rejects contracts and zod as not allowed, naming the route and chain", () => {
    const contracts = client("[project]/packages/contracts/dist/index.js");
    const zod = client(pkg("zod", "v4/classic/external.js"));
    const result = violations({
      deps: { [PAGE]: [contracts], [contracts]: [zod] },
    });
    expect(result.map((v) => [v.origin, v.status])).toEqual([
      ["packages/contracts/", "not-allowed"],
      ["zod", "not-allowed"],
    ]);
    const message = formatViolation(result[1]);
    expect(message).toContain("zod is not allowed in the public bundle");
    expect(message).toContain(
      "module: node_modules/zod/v4/classic/external.js",
    );
    expect(message).toContain("route: /");
    expect(message).toContain(
      "imported via: apps/site/app/leaf.tsx -> packages/contracts/dist/index.js -> node_modules/zod/v4/classic/external.js",
    );
  });

  it("catches a module merged into a part but missing from outputs", () => {
    const [violation] = violations({ parts: [pkg("left-pad")] });
    expect(violation).toMatchObject({
      origin: "left-pad",
      status: "not-allowed",
    });
  });

  it("accepts a static file route without browser output (the favicon)", () => {
    const records = [
      ...graph(),
      { type: "route", route: "/favicon.ico", entries: [] },
    ];
    const result = checkGraph(records);
    expect(result.violations).toEqual([]);
    expect(result.routes).toEqual(["/", "/favicon.ico"]);
  });

  it("rejects an unrecognised origin", () => {
    const [violation] = violations({ parts: ["[virtual]/thing.js"] });
    expect(violation.status).toBe("not-allowed");
  });

  it.each([
    ["no meta record", (records) => records.slice(1)],
    [
      "another schema_version",
      (records) => [{ type: "meta", schema_version: 2 }, ...records.slice(1)],
    ],
    [
      "no route records",
      (records) => records.filter((r) => r.type !== "route"),
    ],
    [
      "a route without browser output",
      (records) => [...records, { type: "route", route: "/other" }],
    ],
    [
      "a browser output naming an unknown route",
      (records) => [
        ...records,
        {
          type: "output",
          route: "/ghost",
          filename: "[client-fs]/_next/static/chunks/b.js",
          modules: [],
        },
      ],
    ],
    [
      "a browser part naming an unknown route",
      (records) => [
        ...records,
        {
          type: "part",
          route: "/ghost",
          filename: "[client-fs]/_next/static/chunks/b.js",
          source_path: pkg("left-pad"),
        },
      ],
    ],
    [
      "a browser output without a modules list",
      (records) =>
        records.map((r) =>
          r.type === "output" && r.filename.startsWith("[client-fs]")
            ? { ...r, modules: undefined }
            : r,
        ),
    ],
    [
      "a route_count that differs from the route records",
      (records) => [
        { type: "meta", schema_version: 1, route_count: 2 },
        ...records.slice(1),
      ],
    ],
    [
      "a selected_routes that differs from the route records",
      (records) => [
        { type: "meta", schema_version: 1, selected_routes: 0 },
        ...records.slice(1),
      ],
    ],
  ])("fails closed on %s", (_name, change) => {
    expect(() => checkGraph(change(graph()))).toThrow(BundleCheckError);
  });
});

describe("parseGraph", () => {
  it("fails closed on empty or non-JSON output", () => {
    expect(() => parseGraph("")).toThrow(/empty/);
    expect(() => parseGraph('{"type":"meta"}\nnot json')).toThrow(/line 2/);
  });
});

describe("moduleOrigin", () => {
  it("names packages, scoped packages and workspace paths", () => {
    expect(moduleOrigin(pkg("@swc/helpers")).label).toBe("@swc/helpers");
    expect(moduleOrigin(client(pkg("next"))).label).toBe("next");
    expect(moduleOrigin("[project]/packages/public-ui/a.css").label).toBe(
      "packages/public-ui/",
    );
    expect(moduleOrigin("[externals]/node:fs").builtin).toBe("node:fs");
  });

  it("treats an npm package named like a Node built-in as a plain package", () => {
    const events = moduleOrigin(
      "[project]/node_modules/.pnpm/events@3.3.0/node_modules/events/events.js",
    );
    expect(events).toEqual({ label: "events", package: "events" });
    expect(classifyOrigin(events).status).toBe("not-allowed");
  });
});
