// Public-bundle composition gate (AD-2, AD-20, NFR-PERF-3, story 1.9). Run with
// `pnpm check:bundle` after `pnpm build:contracts`.
//
// Runs Next.js's own Turbopack analyzer on an app (`next analyze -o`, then
// `next analyze export`) and checks every module that reaches the browser
// against two lists, by origin (package name or workspace path), never by
// module count or numeric module ID:
// - the deny list, which no allowlist entry overrides: server-only and
//   CMS-only packages, apps/cms and apps/api modules, and Node.js built-ins;
// - the browser allowlist: every other origin needs an explicit entry here.
// A browser module is one listed in a `[client-fs]` output, the source of a
// `[client-fs]` part, or reachable from those through module dependencies
// (production builds merge some modules into others, so outputs alone miss
// them). Fails closed on a build error, a missing or unexpected graph, or a
// route without browser output (other than the file routes in FILE_ROUTES).
//
// Usage: node tooling/check-public-bundle.mjs [appDir] (default apps/site).
import { spawnSync } from "node:child_process";
import { realpathSync, rmSync } from "node:fs";
import { createRequire, isBuiltin } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SCHEMA_VERSION = 1;

/** Package origins allowed in the public browser bundle. */
export const ALLOWED_PACKAGES = [
  "next",
  "react",
  "react-dom",
  "scheduler",
  "@swc/helpers",
  "clsx",
];
/** Workspace path origins allowed in the public browser bundle. */
export const ALLOWED_WORKSPACE_PATHS = ["apps/site/", "packages/public-ui/"];

/**
 * Routes that serve a static file and never ship browser JavaScript: Next's
 * static metadata file routes (the favicon, story 6.9; the sitemap and
 * robots.txt, story 18.1) and the link preview images (18.1), whose renderer
 * therefore stays out of the browser. Every other route without browser
 * output still fails closed; a listed route that does have browser output is
 * checked like any other.
 */
export const FILE_ROUTES = [
  "/favicon.ico",
  "/robots.txt",
  "/sitemap.xml",
  "/[locale]/og.png",
  "/[locale]/work/og.png",
  "/[locale]/profile/og.png",
  "/[locale]/accessibility/og.png",
  "/[locale]/work/[slug]/og.png",
  "/[locale]/work/[slug]/adr/[number]/og.png",
];

/** Origins that are never allowed, whatever the allowlist says. */
export const DENIED = [
  { test: (o) => o.workspace === "apps/cms/", why: "CMS-only workspace" },
  { test: (o) => o.workspace === "apps/api/", why: "server-only workspace" },
  { test: (o) => /^pg/.test(o.package), why: "server-only database driver" },
  { test: (o) => /^kysely/.test(o.package), why: "server-only query builder" },
  {
    test: (o) => o.package === "fastify" || /^@fastify\//.test(o.package),
    why: "server-only HTTP framework",
  },
  {
    test: (o) =>
      o.package === "better-auth" || /^@better-auth\//.test(o.package),
    why: "CMS-only auth",
  },
  { test: (o) => /^@tiptap\//.test(o.package), why: "CMS-only editor" },
  { test: (o) => /^prosemirror-/.test(o.package), why: "CMS-only editor" },
  { test: (o) => o.package === "pdfjs-dist", why: "CMS-only PDF renderer" },
  { test: (o) => o.builtin !== undefined, why: "Node.js built-in" },
];

export class BundleCheckError extends Error {}

/**
 * Works out a module's origin from its analyzer path or ident.
 * @param {string} modulePath e.g. `[project]/node_modules/.pnpm/x@1/node_modules/x/a.js`
 * @returns {{ label: string, package?: string, workspace?: string, builtin?: string, runtime?: boolean }}
 */
export function moduleOrigin(modulePath) {
  // Drop the layer and transition annotations of an ident: "<path> [app-client] (…)".
  const bare = modulePath.split(" ")[0];
  if (bare.startsWith("[turbopack]/")) {
    // Turbopack's own browser runtime ships with `next`.
    return { label: "next", package: "next", runtime: true };
  }
  const external = bare.match(/^\[externals\]\/(.+)$/);
  if (external) {
    const name = external[1];
    if (isBuiltin(name)) return { label: name, builtin: name };
    return { label: `external ${name}` };
  }
  const project = bare.match(/^\[project\]\/(.+)$/);
  if (!project) return { label: `unrecognised origin ${bare}` };
  const rel = project[1];
  const index = rel.lastIndexOf("node_modules/");
  if (index !== -1) {
    const parts = rel.slice(index + "node_modules/".length).split("/");
    const name = parts[0].startsWith("@")
      ? `${parts[0]}/${parts[1]}`
      : parts[0];
    return { label: name, package: name };
  }
  const [top, second] = rel.split("/");
  if ((top === "apps" || top === "packages") && second) {
    return { label: `${top}/${second}/`, workspace: `${top}/${second}/` };
  }
  return { label: `${top}/`, workspace: `${top}/` };
}

/**
 * Classifies one origin.
 * @returns {{ status: "allowed" } | { status: "forbidden" | "not-allowed", why: string }}
 */
export function classifyOrigin(origin) {
  const denied = DENIED.find((rule) => rule.test(origin));
  if (denied) return { status: "forbidden", why: denied.why };
  if (origin.package && ALLOWED_PACKAGES.includes(origin.package)) {
    return { status: "allowed" };
  }
  if (origin.workspace && ALLOWED_WORKSPACE_PATHS.includes(origin.workspace)) {
    return { status: "allowed" };
  }
  return { status: "not-allowed", why: "not in the browser allowlist" };
}

/** Shortens an analyzer ident for messages. */
export function shortName(ident) {
  return ident
    .split(" ")[0]
    .replace(/^\[project\]\//, "")
    .replace(/node_modules\/\.pnpm\/[^/]+\/node_modules\//, "node_modules/");
}

/**
 * Parses `next analyze export` JSON Lines.
 * @param {string} text the command's stdout
 * @returns {object[]} records
 */
export function parseGraph(text) {
  const lines = String(text)
    .split("\n")
    .filter((line) => line.trim());
  if (!lines.length) throw new BundleCheckError("analyzer graph is empty");
  return lines.map((line, index) => {
    try {
      return JSON.parse(line);
    } catch {
      throw new BundleCheckError(
        `analyzer graph line ${index + 1} is not JSON: ${line.slice(0, 120)}`,
      );
    }
  });
}

const isClient = (filename) =>
  typeof filename === "string" && filename.startsWith("[client-fs]");

/**
 * Checks an analyzer graph. Pure: no I/O.
 * @param {object[]} records `next analyze export` records
 * @returns {{ routes: string[], origins: string[], moduleCount: number,
 *   violations: { status: string, origin: string, why: string, routes: string[],
 *   module: string, modules: string[], chain: string[] }[] }}
 */
export function checkGraph(records) {
  const meta = records.find((record) => record?.type === "meta");
  if (!meta) throw new BundleCheckError("analyzer graph has no meta record");
  if (meta.schema_version !== SCHEMA_VERSION) {
    throw new BundleCheckError(
      `analyzer graph schema_version is ${JSON.stringify(meta.schema_version)}, expected ${SCHEMA_VERSION}; review this check against the new format`,
    );
  }

  const modules = new Map();
  for (const record of records) {
    if (record?.type === "module" && typeof record.ident === "string") {
      modules.set(record.ident, record);
    }
  }
  const routes = [
    ...new Set(
      records
        .filter((record) => record?.type === "route")
        .map((record) => record.route),
    ),
  ];
  if (!modules.size || !routes.length) {
    throw new BundleCheckError("analyzer graph has no module or route records");
  }
  const routeRecords = records.filter((record) => record?.type === "route");
  for (const key of ["route_count", "selected_routes"]) {
    if (meta[key] !== undefined && meta[key] !== routeRecords.length) {
      throw new BundleCheckError(
        `analyzer meta ${key} is ${JSON.stringify(meta[key])} but the graph has ${routeRecords.length} route records`,
      );
    }
  }
  for (const record of records) {
    if (!isClient(record?.filename)) continue;
    if (record.type !== "output" && record.type !== "part") continue;
    if (!routes.includes(record.route)) {
      throw new BundleCheckError(
        `browser ${record.type} ${record.filename} names unknown route ${JSON.stringify(record.route)}`,
      );
    }
    if (record.type === "output" && !Array.isArray(record.modules)) {
      throw new BundleCheckError(
        `browser output ${record.filename} has no modules list`,
      );
    }
  }

  // Per route: the browser modules and, for each, the module it was reached from.
  const byModule = new Map(); // ident or path -> { routes: Set, parent }
  const noOutput = [];
  for (const route of routes) {
    const roots = new Set();
    const partSources = new Set();
    for (const record of records) {
      if (record?.route !== route || !isClient(record.filename)) continue;
      if (record.type === "output" && Array.isArray(record.modules)) {
        for (const ident of record.modules) roots.add(ident);
      }
      // A part's source is an emitted asset when it is itself a [client-fs]
      // file; that asset's source module is reached through the dependencies.
      if (
        record.type === "part" &&
        typeof record.source_path === "string" &&
        !isClient(record.source_path)
      ) {
        partSources.add(record.source_path);
      }
    }
    if (!roots.size && !partSources.size) {
      if (!FILE_ROUTES.includes(route)) noOutput.push(route);
      continue;
    }

    // Breadth-first from the output modules, so each recorded parent gives a
    // shortest importer chain.
    const parents = new Map([...roots].map((ident) => [ident, null]));
    const queue = [...roots];
    for (let i = 0; i < queue.length; i += 1) {
      const deps = modules.get(queue[i])?.dependencies ?? {};
      for (const dep of [...(deps.sync ?? []), ...(deps.async ?? [])]) {
        if (typeof dep !== "string" || parents.has(dep)) continue;
        parents.set(dep, queue[i]);
        queue.push(dep);
      }
    }
    // Parts name merged code by source path; any not reached above count too.
    const reached = new Set(
      [...parents.keys()].map((ident) => modules.get(ident)?.path ?? ident),
    );
    for (const source of partSources) {
      if (!reached.has(source)) parents.set(source, null);
    }

    for (const [ident, parent] of parents) {
      const entry = byModule.get(ident) ?? { routes: new Set(), parent };
      entry.routes.add(route);
      byModule.set(ident, entry);
    }
  }
  if (noOutput.length) {
    throw new BundleCheckError(
      `no browser output for route${noOutput.length > 1 ? "s" : ""} ${noOutput.join(", ")}`,
    );
  }

  const chainOf = (ident) => {
    const chain = [];
    const seen = new Set();
    for (let at = ident; at && !seen.has(at); at = byModule.get(at)?.parent) {
      seen.add(at);
      chain.unshift(shortName(at));
    }
    return chain;
  };

  const origins = new Set();
  const violations = new Map(); // origin label -> violation
  for (const [ident, { routes: moduleRoutes }] of byModule) {
    const origin = moduleOrigin(modules.get(ident)?.path ?? ident);
    origins.add(origin.label);
    const verdict = classifyOrigin(origin);
    if (verdict.status === "allowed") continue;
    const chain = chainOf(ident);
    const found = violations.get(origin.label);
    if (found) {
      found.modules.push(shortName(ident));
      for (const route of moduleRoutes) found.routes.add(route);
      // Name the module nearest an entry: its chain shows who imported it.
      if (chain.length < found.chain.length) {
        found.module = shortName(ident);
        found.chain = chain;
      }
      continue;
    }
    violations.set(origin.label, {
      status: verdict.status,
      origin: origin.label,
      why: verdict.why,
      routes: new Set(moduleRoutes),
      module: shortName(ident),
      modules: [shortName(ident)],
      chain,
    });
  }

  return {
    routes,
    origins: [...origins].sort(),
    moduleCount: byModule.size,
    violations: [...violations.values()]
      .map((violation) => ({
        ...violation,
        routes: [...violation.routes].sort(),
        modules: [...new Set(violation.modules)].sort(),
      }))
      .sort((a, b) => a.origin.localeCompare(b.origin)),
  };
}

/** One message per violation: module, origin, routes and importer chain. */
export function formatViolation(violation) {
  const verdict =
    violation.status === "forbidden"
      ? `is forbidden in the public bundle (${violation.why}; the allowlist cannot override this)`
      : `is not allowed in the public bundle (${violation.why})`;
  const more = violation.modules.length - 1;
  const lines = [
    `${violation.origin} ${verdict}`,
    `  module: ${violation.module}${more ? ` (+${more} more from ${violation.origin})` : ""}`,
    `  route${violation.routes.length > 1 ? "s" : ""}: ${violation.routes.join(", ")}`,
  ];
  if (violation.chain.length > 1) {
    lines.push(`  imported via: ${violation.chain.join(" -> ")}`);
  }
  return lines.join("\n");
}

// The build's own message, without Turbopack's internal execution trace.
function buildMessage(text) {
  return String(text)
    .split("\n")
    .filter((line) => !/^(- Execution of |Debug info:)/.test(line.trim()))
    .filter((line, i, all) => line.trim() || all[i - 1]?.trim())
    .slice(-40)
    .join("\n")
    .trim();
}

function runNext(nextBin, args, appDir, label) {
  const result = spawnSync(process.execPath, [nextBin, ...args], {
    cwd: appDir,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    // Two calls per check must fit in the build test's 240 s limit.
    timeout: 120_000,
  });
  if (result.error || result.signal !== null) {
    throw new BundleCheckError(
      `analysis failed (could not run next: ${result.error?.message ?? result.signal})`,
    );
  }
  if (result.status !== 0) {
    const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
    throw new BundleCheckError(
      `analysis failed (${label}): next ${args.join(" ")} exited with ${result.status}\n${buildMessage(output)}`,
    );
  }
  return result.stdout;
}

/**
 * Runs the analyzer on an app and checks its graph.
 * @param {string} appDir the Next.js app directory
 */
export function analyzeApp(appDir) {
  let nextBin;
  try {
    nextBin = createRequire(path.join(appDir, "package.json")).resolve(
      "next/dist/bin/next",
    );
  } catch {
    throw new BundleCheckError(`cannot resolve next from ${appDir}`);
  }
  // A failed analysis leaves an earlier graph in place; never read a stale one.
  rmSync(path.join(appDir, ".next/diagnostics/analyze"), {
    recursive: true,
    force: true,
  });
  runNext(nextBin, ["analyze", "-o"], appDir, "build rejected");
  const text = runNext(nextBin, ["analyze", "export"], appDir, "export");
  return checkGraph(parseGraph(text));
}

function main() {
  const appDir = path.resolve(process.argv[2] ?? path.join(ROOT, "apps/site"));
  const shown = path.relative(ROOT, appDir) || ".";
  let result;
  try {
    result = analyzeApp(appDir);
  } catch (error) {
    const message =
      error instanceof BundleCheckError ? error.message : String(error);
    console.error(`Public bundle check for ${shown} failed closed: ${message}`);
    process.exit(1);
  }
  if (result.violations.length) {
    for (const violation of result.violations) {
      console.error(formatViolation(violation));
    }
    console.error(
      `Public bundle check for ${shown} failed: ${result.violations.length} origin${result.violations.length === 1 ? "" : "s"} not permitted in the browser bundle. Deny-listed origins must be removed; any other new origin needs a deliberate entry in ALLOWED_PACKAGES or ALLOWED_WORKSPACE_PATHS (tooling/check-public-bundle.mjs).`,
    );
    process.exit(1);
  }
  console.log(
    `Public bundle check for ${shown} passed: ${result.routes.length} routes, browser modules from ${result.origins.join(", ")}.`,
  );
}

// Compare realpaths: import.meta.url is already resolved, argv[1] may be a
// symlink, and a mismatch would skip main() and let the gate pass silently.
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === realpathSync(process.argv[1])
) {
  main();
}
