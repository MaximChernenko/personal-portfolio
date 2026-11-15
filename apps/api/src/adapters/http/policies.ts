// Fail-closed route policies (story 5.1, AD-15). Every route declares exactly
// one policy as `config.policy`:
//
// - `public`: served to anyone.
// - `owner`, `export`: denied with the same 401 `unauthenticated` for every
//   request until authentication exists (epic 7, story 9.6).
//
// A root `onRoute` hook validates the policy of every registration (shorthand,
// `route()`, plugins at any depth, generated `HEAD` routes) and records it;
// a missing, invalid or conflicting policy (a GET and its HEAD twin included)
// fails startup naming the route. A root `onRequest` guard, the first hook of
// every request, answers unmatched requests with 404 and enforces the recorded
// policy (never the live `config`, which a later hook could change) before
// body parsing, validation, child hooks, handlers or the database.
// Nothing here accepts an authenticator, identity, policy map or override.
import type { FastifyInstance } from "fastify";
import { sendProblem } from "./problem.js";

export const POLICIES = ["public", "owner", "export"] as const;
export type Policy = (typeof POLICIES)[number];

declare module "fastify" {
  interface FastifyContextConfig {
    policy: Policy;
  }
}

/** Startup failure for a route without exactly one valid policy. Names the route only. */
export class RoutePolicyError extends Error {
  constructor(route: string, problem: string) {
    super(
      `Route ${route} ${problem}: config.policy must be one of ${POLICIES.join(", ")}.`,
    );
    this.name = "RoutePolicyError";
  }
}

export interface RoutePolicy {
  readonly method: string;
  readonly url: string;
  readonly policy: Policy;
}

const tables = new WeakMap<FastifyInstance, Map<string, RoutePolicy>>();

function isPolicy(value: unknown): value is Policy {
  return (POLICIES as readonly unknown[]).includes(value);
}

function routeKey(method: string, url: string): string {
  return `${method.toUpperCase()} ${url}`;
}

/** The policy a route declares; throws naming the route when it is not exactly one valid policy. */
function declaredPolicy(config: unknown, route: string): Policy {
  const hasPolicy =
    typeof config === "object" &&
    config !== null &&
    Object.hasOwn(config, "policy");
  if (!hasPolicy) throw new RoutePolicyError(route, "declares no policy");
  const policy: unknown = (config as { policy: unknown }).policy;
  if (!isPolicy(policy)) {
    throw new RoutePolicyError(route, "declares an invalid policy");
  }
  return policy;
}

/**
 * Installs the validating recorder and the guard. Call it on a fresh root
 * instance before anything else, so the guard is the first `onRequest` hook
 * and no route predates the recorder.
 */
export function installRoutePolicies(app: FastifyInstance): void {
  if (tables.has(app)) {
    throw new Error("route policies are already installed on this instance");
  }
  const table = new Map<string, RoutePolicy>();
  tables.set(app, table);

  app.addHook("onRoute", (route) => {
    const methods = [route.method].flat();
    const policy = declaredPolicy(
      route.config,
      `${methods.join(",")} ${route.url}`,
    );
    for (const method of methods) {
      const key = routeKey(method, route.url);
      // A GET and its HEAD twin must share a policy: Fastify builds the
      // generated HEAD from the config as later onRoute hooks left it.
      const upper = method.toUpperCase();
      const twin =
        upper === "GET" ? "HEAD" : upper === "HEAD" ? "GET" : undefined;
      for (const other of [key, twin && routeKey(twin, route.url)]) {
        const recorded = other ? table.get(other) : undefined;
        if (recorded !== undefined && recorded.policy !== policy) {
          throw new RoutePolicyError(
            key,
            "is registered with conflicting policies",
          );
        }
      }
      table.set(key, { method: upper, url: route.url, policy });
    }
  });

  // Callback style: `done()` runs only when the request may proceed, and
  // never after a reply, so nothing later in the lifecycle runs for a denied
  // or unmatched request.
  app.addHook("onRequest", (request, reply, done) => {
    if (request.is404) {
      // Unmatched: answered here, before body parsing and before any
      // not-found handler (a plugin's own included) runs.
      sendProblem(reply, "not_found");
      return;
    }
    const url = request.routeOptions.url;
    const recorded =
      url === undefined ? undefined : table.get(routeKey(request.method, url));
    if (recorded?.policy === "public") {
      done();
      return;
    }
    sendProblem(reply, "unauthenticated");
  });
}

/**
 * Every recorded route with its policy, sorted by URL then method. The records
 * are copies: the guard reads the originals, so callers must not reach them.
 */
export function routePolicyTable(app: FastifyInstance): readonly RoutePolicy[] {
  const table = tables.get(app);
  if (table === undefined) {
    throw new Error("route policies are not installed on this instance");
  }
  return [...table.values()]
    .map((record) => ({ ...record }))
    .sort(
      (a, b) => a.url.localeCompare(b.url) || a.method.localeCompare(b.method),
    );
}
