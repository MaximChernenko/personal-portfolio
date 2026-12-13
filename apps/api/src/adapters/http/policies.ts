// Fail-closed route policies (story 5.1, AD-15). Every route declares exactly
// one policy as `config.policy`:
//
// - `public`: served to anyone.
// - `owner`: served only when the required owner check (story 7.1,
//   owner-session.ts) resolves `true`: a signed session cookie naming a live
//   session with an MFA stamp. `false` is the same 401 `unauthenticated`; a
//   rejected check goes to the root error handler (500), never to the route.
// - `export`: served only to a request presenting the read-only export
//   credential (story 9.6): exactly one `Authorization: Bearer <credential>`
//   header whose SHA-256 digest equals the configured one. Every other
//   request gets the same 401, with `cache-control: no-store`.
//
// A root `onRoute` hook validates the policy of every registration (shorthand,
// `route()`, plugins at any depth, generated `HEAD` routes) and records it;
// a missing, invalid or conflicting policy (a GET and its HEAD twin included)
// fails startup naming the route. A root `onRequest` guard, the first hook of
// every request, answers unmatched requests with 404 and enforces the recorded
// policy (never the live `config`, which a later hook could change) before
// body parsing, validation, child hooks, handlers or the database.
// The only inputs are the export credential's digest, the owner check and
// the CSRF origin, all required: there is no identity, policy map or
// override, and neither credential can serve a route of the other policy.
//
// Story 7.4: before any policy is applied, the guard refuses a
// state-changing request on an `owner` route or an auth route that fails the
// CSRF rule (csrf.ts) with `403 forbidden`. That check reads headers only and
// only refuses; a request that passes it still meets its route's policy.
import type { FastifyInstance, FastifyRequest } from "fastify";
import { csrfAllowed, csrfGuarded } from "./csrf.js";
import {
  DIGEST_BYTES,
  matches,
  presentedCredential,
} from "./export-credential.js";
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
 * Whether a request is the Owner's (story 7.1). Reads only the session
 * cookie; rejects on any error.
 */
export type OwnerAuthenticated = (request: FastifyRequest) => Promise<boolean>;

export interface RoutePolicyOptions {
  /** SHA-256 digest of the one export credential: exactly 32 bytes. */
  readonly exportCredentialDigest: Buffer;
  /** The `owner` policy's check; required. */
  readonly ownerAuthenticated: OwnerAuthenticated;
  /** AUTH_ORIGIN, the only `Origin` a guarded mutation may carry (csrf.ts). */
  readonly csrfOrigin: string;
}

/**
 * Installs the validating recorder and the guard. Call it on a fresh root
 * instance before anything else, so the guard is the first `onRequest` hook
 * and no route predates the recorder. Throws when the digest is not 32 bytes,
 * the owner check is not a function or the CSRF origin is not a non-empty
 * string.
 */
export function installRoutePolicies(
  app: FastifyInstance,
  {
    exportCredentialDigest,
    ownerAuthenticated,
    csrfOrigin,
  }: RoutePolicyOptions,
): void {
  if (tables.has(app)) {
    throw new Error("route policies are already installed on this instance");
  }
  if (
    !Buffer.isBuffer(exportCredentialDigest) ||
    exportCredentialDigest.length !== DIGEST_BYTES
  ) {
    throw new Error("the export credential digest must be 32 bytes");
  }
  if (typeof ownerAuthenticated !== "function") {
    throw new Error("the owner check is required");
  }
  if (typeof csrfOrigin !== "string" || csrfOrigin === "") {
    throw new Error("the CSRF origin is required");
  }
  // A private copy: a caller mutating its buffer cannot change the guard.
  const digest = Buffer.from(exportCredentialDigest);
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
    if (
      recorded !== undefined &&
      csrfGuarded(request.method, recorded) &&
      !csrfAllowed(request.headers, csrfOrigin)
    ) {
      // Refused before the owner check and before any database work.
      sendProblem(reply, "forbidden");
      return;
    }
    if (recorded?.policy === "public") {
      done();
      return;
    }
    if (recorded?.policy === "owner") {
      // Only a resolved `true` lets the request on; `done` runs once, and
      // never after a reply. A rejection goes to the root error handler.
      let check: Promise<boolean>;
      try {
        check = ownerAuthenticated(request);
      } catch (error) {
        done(error as Error);
        return;
      }
      check.then(
        (owner) => {
          if (owner === true) {
            done();
            return;
          }
          sendProblem(reply, "unauthenticated");
        },
        (error: unknown) => {
          done(
            error instanceof Error ? error : new Error("owner check failed"),
          );
        },
      );
      return;
    }
    if (recorded?.policy === "export") {
      // Raw headers: Node keeps only the first `authorization` line.
      const credential = presentedCredential(request.raw.rawHeaders);
      if (credential !== undefined && matches(credential, digest)) {
        done();
        return;
      }
      reply.header("cache-control", "no-store");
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
