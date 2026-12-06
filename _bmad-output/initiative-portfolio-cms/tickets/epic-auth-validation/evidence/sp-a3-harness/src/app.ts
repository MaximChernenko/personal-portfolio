// Disposable SP-A3 harness: the system under test. better-auth 1.7.29 mounted
// in Fastify behind a fail-closed gate with per-context allowlists, the
// session_security_context writer (hooks.after) and the R2 replay guard
// (hooks.before on /two-factor/verify-totp). Not product code.
import { createHash, timingSafeEqual } from "node:crypto";
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from "fastify";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { twoFactor, TWO_FACTOR_ERROR_CODES } from "better-auth/plugins/two-factor";
import { sql, type Kysely } from "kysely";
import {
  flushObservations,
  observe,
  openDatabase,
  pairBarrier,
  requestStore,
  type RequestStore,
} from "./db.ts";

export const BASE_PATH = "/api/auth";
export const IDLE_LIMIT_MS = 30 * 60 * 1000;
export const ENROLMENT_TOKEN_HEADER = "x-harness-enrolment-token";
export const PAIR_HEADER = "x-harness-pair";
export const GATE_HEADER = "x-harness-gate";
const VERIFY_TOTP = "/two-factor/verify-totp";
const VERIFY_BACKUP_CODE = "/two-factor/verify-backup-code";
const SIGN_IN_EMAIL = "/sign-in/email";

// ---------------------------------------------------------------------------
// Runner-only switches, read once at startup.

export interface Switches {
  /** GUARD=off disables the R2 replay guard (positive control only). */
  readonly guard: boolean;
  /** BARRIERS=on binds x-harness-pair to AsyncLocalStorage (paired runs only). */
  readonly barriers: boolean;
}

export function readSwitches(env: NodeJS.ProcessEnv): Switches {
  return { guard: env.GUARD !== "off", barriers: env.BARRIERS === "on" };
}

// ---------------------------------------------------------------------------
// Policy map (AD-15 policy + AD-14 per-context allowlist). Exactly one entry
// per runtime endpoint; written out by hand so that A3-20 compares it with
// the router rather than deriving it from the router.

export type ContextState = "none" | "enrolment" | "recovery" | "owner";
export type Policy = "public" | "owner" | "export";
export const STATES: readonly ContextState[] = ["none", "enrolment", "recovery", "owner"];
const ANY: readonly ContextState[] = STATES;

export interface PolicyEntry {
  readonly method: string;
  readonly path: string;
  readonly policy: Policy;
  readonly allow: readonly ContextState[];
  /** Allowed for a session whose context is missing, stale or invalid. */
  readonly allowWithoutContext?: true;
}

const blocked = (method: string, path: string): PolicyEntry => ({
  method,
  path,
  policy: "owner",
  allow: [],
});

export const FRAMEWORK_POLICY_MAP: readonly PolicyEntry[] = [
  // Allowed in "none" (no session).
  { method: "POST", path: "/sign-in/email", policy: "public", allow: ["none"] },
  { method: "POST", path: VERIFY_TOTP, policy: "public", allow: ["none", "enrolment", "recovery"] },
  { method: "POST", path: VERIFY_BACKUP_CODE, policy: "public", allow: ["none"] },
  // Any state.
  { method: "GET", path: "/get-session", policy: "public", allow: ANY },
  { method: "POST", path: "/get-session", policy: "public", allow: ANY },
  { method: "POST", path: "/sign-out", policy: "public", allow: ANY, allowWithoutContext: true },
  // enrolment / recovery.
  { method: "POST", path: "/two-factor/enable", policy: "owner", allow: ["enrolment", "recovery"] },
  { method: "POST", path: "/two-factor/get-totp-uri", policy: "owner", allow: ["enrolment", "recovery"] },
  { method: "POST", path: "/two-factor/generate-backup-codes", policy: "owner", allow: ["recovery", "owner"] },
  { method: "POST", path: "/revoke-sessions", policy: "owner", allow: ["recovery", "owner"] },
  // owner.
  { method: "GET", path: "/list-sessions", policy: "owner", allow: ["owner"] },
  { method: "POST", path: "/revoke-session", policy: "owner", allow: ["owner"] },
  { method: "POST", path: "/revoke-other-sessions", policy: "owner", allow: ["owner"] },
  { method: "POST", path: "/change-password", policy: "owner", allow: ["owner"] },
  // Blocked in every state.
  blocked("GET", "/account-info"),
  blocked("GET", "/callback/:id"),
  blocked("POST", "/callback/:id"),
  blocked("GET", "/delete-user/callback"),
  blocked("GET", "/error"),
  blocked("GET", "/list-accounts"),
  blocked("GET", "/ok"),
  blocked("GET", "/reset-password/:token"),
  blocked("GET", "/verify-email"),
  blocked("POST", "/change-email"),
  blocked("POST", "/delete-user"),
  blocked("POST", "/get-access-token"),
  blocked("POST", "/link-social"),
  blocked("POST", "/refresh-token"),
  blocked("POST", "/request-password-reset"),
  blocked("POST", "/reset-password"),
  blocked("POST", "/send-verification-email"),
  blocked("POST", "/sign-in/social"),
  blocked("POST", "/sign-up/email"),
  blocked("POST", "/two-factor/disable"),
  blocked("POST", "/two-factor/send-otp"),
  blocked("POST", "/two-factor/verify-otp"),
  blocked("POST", "/unlink-account"),
  blocked("POST", "/update-session"),
  blocked("POST", "/update-user"),
  blocked("POST", "/verify-password"),
];

/** Harness (Fastify) routes and their single policy each. */
export const HARNESS_ROUTES: readonly PolicyEntry[] = [
  { method: "GET", path: "/api/health", policy: "public", allow: ANY },
  { method: "GET", path: "/api/owner-probe", policy: "owner", allow: ["owner"] },
  { method: "GET", path: "/api/export-probe", policy: "export", allow: [] },
];

export interface RuntimeEndpoint {
  readonly method: string;
  readonly path: string;
  readonly key: string;
}

/**
 * The framework's routed endpoints, read from `auth.api` the way better-call's
 * router builds its table: entries with a `path`, without
 * `metadata.SERVER_ONLY`, with `options.method` arrays expanded.
 */
export function frameworkEndpoints(api: Record<string, unknown>): RuntimeEndpoint[] {
  const out: RuntimeEndpoint[] = [];
  for (const [key, value] of Object.entries(api)) {
    const endpoint = value as {
      path?: string;
      options?: { method?: string | string[]; metadata?: { SERVER_ONLY?: boolean } };
    };
    if (!endpoint?.path || !endpoint.options) continue;
    if (endpoint.options.metadata?.SERVER_ONLY) continue;
    for (const method of [endpoint.options.method ?? "*"].flat()) {
      out.push({ method, path: endpoint.path, key });
    }
  }
  return out.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
}

export interface Coverage {
  readonly missing: readonly string[];
  readonly duplicated: readonly string[];
  readonly stale: readonly string[];
  readonly inconsistent: readonly string[];
}

export function policyCoverage(
  runtime: readonly RuntimeEndpoint[],
  map: readonly PolicyEntry[],
): Coverage {
  const runtimeKeys = new Set(runtime.map((e) => `${e.method} ${e.path}`));
  const counts = new Map<string, number>();
  for (const entry of map) {
    const key = `${entry.method} ${entry.path}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const inconsistent = map
    .filter(
      (e) =>
        (e.policy === "public" && !e.allow.includes("none")) ||
        (e.policy === "owner" && e.allow.includes("none")) ||
        (e.policy === "export" && e.allow.length > 0),
    )
    .map((e) => `${e.method} ${e.path}`);
  return {
    missing: [...runtimeKeys].filter((k) => !counts.has(k)).sort(),
    duplicated: [...counts].filter(([, n]) => n > 1).map(([k]) => k).sort(),
    stale: [...counts.keys()].filter((k) => !runtimeKeys.has(k)).sort(),
    inconsistent,
  };
}

function coverageOk(c: Coverage): boolean {
  return (
    c.missing.length === 0 &&
    c.duplicated.length === 0 &&
    c.stale.length === 0 &&
    c.inconsistent.length === 0
  );
}

/** Same segment matching as the router: static segments, `:param` = one non-empty segment. */
export function matchFrameworkEntry(method: string, path: string): PolicyEntry | undefined {
  if (!path.startsWith("/") || path.includes("//") || (path.length > 1 && path.endsWith("/"))) {
    return undefined;
  }
  const segments = path.split("/").slice(1);
  let paramMatch: PolicyEntry | undefined;
  for (const entry of FRAMEWORK_POLICY_MAP) {
    if (entry.method !== method) continue;
    const pattern = entry.path.split("/").slice(1);
    if (pattern.length !== segments.length) continue;
    let ok = true;
    let usesParam = false;
    for (let i = 0; i < pattern.length; i += 1) {
      const p = pattern[i]!;
      const s = segments[i]!;
      if (p.startsWith(":")) {
        usesParam = true;
        if (s.length === 0) ok = false;
      } else if (p !== s) {
        ok = false;
      }
      if (!ok) break;
    }
    if (!ok) continue;
    if (!usesParam) return entry;
    paramMatch ??= entry;
  }
  return paramMatch;
}

// ---------------------------------------------------------------------------
// better-auth configuration.

export interface AuthConfig {
  readonly secret: string;
  readonly baseURL: string;
  /** The effect https has in production: the `__Secure-` cookie prefix. */
  readonly useSecureCookies?: boolean;
}

interface Marker {
  readonly incomingSessionId: string | null;
}

/**
 * Builds the options. Only emailAndPassword (disableSignUp) and twoFactor
 * (storeBackupCodes: "encrypted") are configured, with cookieCache off and
 * disableSessionRefresh; everything else is the framework default.
 */
export function authOptions(
  db: Kysely<any>,
  config: AuthConfig,
  switches: Switches,
): BetterAuthOptions {
  const markers = new WeakMap<Request, Marker>();

  async function incomingSession(ctx: {
    getSignedCookie: (name: string, secret: string) => Promise<string | null | false>;
    context: any;
  }): Promise<{ sessionId: string; userId: string } | null> {
    const token = await ctx.getSignedCookie(
      ctx.context.authCookies.sessionToken.name,
      ctx.context.secret,
    );
    if (!token) return null;
    const found = await ctx.context.internalAdapter.findSession(token);
    if (!found || !(new Date(found.session.expiresAt).getTime() > Date.now())) return null;
    return { sessionId: found.session.id, userId: found.user.id };
  }

  async function insertContext(
    sessionId: string,
    context: "enrolment" | "recovery" | "owner",
    mfaMethod: "totp" | "backup_code" | null,
  ): Promise<void> {
    // A context is created once and never upgraded in place.
    await db
      .insertInto("session_security_context")
      .values({
        session_id: sessionId,
        context,
        mfa_method: mfaMethod,
        mfa_verified_at: mfaMethod === null ? null : sql`now()`,
      })
      .onConflict((oc) => oc.column("session_id").doNothing())
      .execute();
  }

  function failed(returned: unknown): boolean {
    if (returned === undefined || returned === null) return true;
    if (returned instanceof APIError) return true;
    if (returned instanceof Response) return !returned.ok;
    return false;
  }

  const before = createAuthMiddleware(async (ctx) => {
    if (ctx.path !== VERIFY_TOTP && ctx.path !== VERIFY_BACKUP_CODE) return;
    if (!ctx.request) return;
    const incoming = await incomingSession(ctx as never);
    markers.set(ctx.request, { incomingSessionId: incoming?.sessionId ?? null });
    if (ctx.path !== VERIFY_TOTP || !switches.guard) return;

    // R2 claim-before-verify: (user, two_factor_id, scope, code), claimed
    // atomically before the framework verifies the code.
    const code = (ctx.body as { code?: unknown } | undefined)?.code;
    if (typeof code !== "string") return;
    let userId: string;
    let scope: "sign-in" | "enrolment";
    if (incoming) {
      userId = incoming.userId;
      scope = "enrolment";
    } else {
      const cookieName = ctx.context.createAuthCookie("two_factor").name;
      const identifier = await ctx.getSignedCookie(cookieName, ctx.context.secret);
      if (!identifier) return; // the framework refuses the request itself
      const challenge = await ctx.context.internalAdapter.findVerificationValue(identifier);
      if (!challenge || !(new Date(challenge.expiresAt).getTime() > Date.now())) return;
      userId = challenge.value;
      scope = "sign-in";
    }
    const row = await ctx.context.adapter.findOne<{ id: string }>({
      model: "twoFactor",
      where: [{ field: "userId", value: userId }],
    });
    if (!row) return;
    const store = requestStore.getStore();
    if (switches.barriers && store?.pair !== undefined) {
      const filled = await pairBarrier(`${store.pair}:claim`);
      observe(filled ? "claim_barrier_released" : "claim_barrier_timeout");
    }
    observe("claim_insert_start");
    const claimed = await db
      .insertInto("totp_claim")
      .values({ user_id: userId, two_factor_id: row.id, scope, code })
      .onConflict((oc) => oc.columns(["user_id", "two_factor_id", "scope", "code"]).doNothing())
      .returning("code")
      .executeTakeFirst();
    observe("claim_insert_end", claimed ? "won" : "lost");
    if (!claimed) {
      // Same error as a wrong code.
      throw APIError.from("UNAUTHORIZED", TWO_FACTOR_ERROR_CODES.INVALID_CODE);
    }
  });

  const after = createAuthMiddleware(async (ctx) => {
    if (failed(ctx.context.returned)) return;
    const fresh = ctx.context.newSession as
      | { session: { id: string }; user: { id: string; twoFactorEnabled?: boolean | null } }
      | null
      | undefined;

    if (ctx.path === SIGN_IN_EMAIL) {
      // Our hook runs before the two-factor plugin's: for an enrolled user this
      // is the first-factor session the plugin deletes next. Only an
      // unenrolled sign-in presenting a valid enrolment token gets `enrolment`.
      if (!fresh || fresh.user.twoFactorEnabled) return;
      const token = ctx.request?.headers.get(ENROLMENT_TOKEN_HEADER);
      if (!token) return;
      const consumed = await db
        .updateTable("enrolment_token")
        .set({ consumed_at: sql`now()` })
        .where("token_sha256", "=", sha256Hex(token))
        .where("user_id", "=", fresh.user.id)
        .where("consumed_at", "is", null)
        .where("expires_at", ">", sql<Date>`now()`)
        .returning("user_id")
        .executeTakeFirst();
      if (consumed) await insertContext(fresh.session.id, "enrolment", null);
      return;
    }

    if (ctx.path === VERIFY_TOTP || ctx.path === VERIFY_BACKUP_CODE) {
      // Only the sign-in path (no session on the incoming request, none
      // resolved by the framework) creates a context; enrolment's
      // replacement session and re-verification never do.
      const marker = ctx.request ? markers.get(ctx.request) : undefined;
      if (!marker || marker.incomingSessionId !== null) return;
      if (ctx.context.session) return;
      if (!fresh) return;
      if (ctx.path === VERIFY_TOTP) await insertContext(fresh.session.id, "owner", "totp");
      else await insertContext(fresh.session.id, "recovery", "backup_code");
      return;
    }

    // Declared activity: a successful POST mutation by a session that holds a
    // live context (never revives a stale one).
    if (ctx.request?.method !== "POST" || ctx.path === "/sign-out") return;
    const incoming = await incomingSession(ctx as never);
    if (!incoming) return;
    await db
      .updateTable("session_security_context")
      .set({ last_activity_at: sql`now()` })
      .where("session_id", "=", incoming.sessionId)
      .where("last_activity_at", ">", sql<Date>`now() - interval '30 minutes'`)
      .execute();
  });

  return {
    appName: "sp-a3-harness",
    secret: config.secret,
    baseURL: config.baseURL,
    basePath: BASE_PATH,
    database: { db, type: "postgres" },
    emailAndPassword: { enabled: true, disableSignUp: true },
    session: { cookieCache: { enabled: false }, disableSessionRefresh: true },
    plugins: [twoFactor({ backupCodeOptions: { storeBackupCodes: "encrypted" } })],
    hooks: { before, after },
    ...(config.useSecureCookies ? { advanced: { useSecureCookies: true } } : {}),
  };
}

export function createAuth(db: Kysely<any>, config: AuthConfig, switches: Switches) {
  return betterAuth(authOptions(db, config, switches));
}

export type Auth = ReturnType<typeof createAuth>;

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

// ---------------------------------------------------------------------------
// Fastify.

function webHeaders(request: FastifyRequest): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (value === undefined) continue;
    for (const v of [value].flat()) headers.append(name, String(v));
  }
  return headers;
}

function deny(reply: FastifyReply, status: number, reason: string): FastifyReply {
  return reply
    .code(status)
    .header(GATE_HEADER, "deny")
    .header("cache-control", "no-store")
    .type("application/json")
    .send({ code: "harness_gate_deny", reason });
}

/** Mounts `/api/auth/*` through `auth.handler`. */
function mountAuth(
  scope: FastifyInstance,
  auth: Auth,
  db: Kysely<any>,
  methods: readonly string[],
  options: { gated: boolean; switches: Switches; origin: string },
): void {
  scope.removeAllContentTypeParsers();
  scope.addContentTypeParser("*", { parseAs: "buffer" }, (_req, body, done) => done(null, body));
  scope.route({
    method: [...methods],
    url: `${BASE_PATH}/*`,
    config: { policy: "framework" },
    handler: async (request, reply) => {
      const url = new URL(request.url, options.origin);
      const path = url.pathname.slice(BASE_PATH.length);
      const raw = request.body as Buffer | undefined;
      if (options.gated && (path === VERIFY_TOTP || path === VERIFY_BACKUP_CODE)) {
        // Gate, body stage (still before the framework): a truthy
        // trustDevice is refused. TextDecoder strips a UTF-8 BOM like
        // Fetch's request.json(); a non-empty body that does not parse is
        // refused (fail closed).
        let parsed: unknown;
        if (raw && raw.length > 0) {
          try {
            parsed = JSON.parse(new TextDecoder().decode(raw));
          } catch {
            return deny(reply, 400, "unparseable_body");
          }
        }
        if (
          parsed !== null &&
          typeof parsed === "object" &&
          (parsed as { trustDevice?: unknown }).trustDevice
        ) {
          return deny(reply, 400, "trust_device_refused");
        }
      }
      let pair: string | undefined;
      let role: string | undefined;
      if (options.switches.barriers) {
        const header = request.headers[PAIR_HEADER];
        if (typeof header === "string" && /^[A-Za-z0-9_-]+:[ab]$/.test(header)) {
          [pair, role] = header.split(":") as [string, string];
        }
      }
      const store: RequestStore = { pair, role, path, events: [], twoFactorReadBarrierDone: false };
      const method = request.method;
      const webRequest = new Request(url, {
        method,
        headers: webHeaders(request),
        body: method === "GET" || method === "HEAD" || !raw || raw.length === 0 ? undefined : new Uint8Array(raw),
      });
      const response = await requestStore.run(store, () => auth.handler(webRequest));
      await flushObservations(db, store.events);
      reply.code(response.status);
      response.headers.forEach((value, name) => {
        if (name.toLowerCase() !== "set-cookie") reply.header(name, value);
      });
      const cookies = response.headers.getSetCookie();
      if (cookies.length > 0) reply.header("set-cookie", cookies);
      return reply.send(Buffer.from(await response.arrayBuffer()));
    },
  });
}

interface RecordedRoute {
  readonly method: string;
  readonly url: string;
  readonly policy: Policy | "framework";
}

export interface GatedApp {
  readonly app: FastifyInstance;
  readonly routes: readonly RecordedRoute[];
}

/**
 * The gated instance: the gate is the first root onRequest hook; a route
 * without exactly one policy stops startup; unmatched requests are 404.
 */
export async function buildGatedApp(input: {
  auth: Auth;
  db: Kysely<any>;
  switches: Switches;
  origin: string;
  exportCredentialSha256: Buffer;
}): Promise<GatedApp> {
  const { auth, db } = input;
  const runtime = frameworkEndpoints(auth.api as never);
  const coverage = policyCoverage(runtime, FRAMEWORK_POLICY_MAP);
  if (!coverageOk(coverage)) {
    throw new Error(`policy map does not cover the router: ${JSON.stringify(coverage)}`);
  }
  const app = Fastify({ logger: false });
  const table = new Map<string, RecordedRoute>();

  app.addHook("onRoute", (route) => {
    const policy = (route.config as { policy?: unknown } | undefined)?.policy;
    if (
      policy !== "public" &&
      policy !== "owner" &&
      policy !== "export" &&
      policy !== "framework"
    ) {
      throw new Error(`route ${String(route.method)} ${route.url} declares no valid policy`);
    }
    for (const method of [route.method].flat()) {
      const key = `${method} ${route.url}`;
      const existing = table.get(key);
      if (existing && existing.policy !== policy) {
        throw new Error(`route ${key} has conflicting policies`);
      }
      table.set(key, { method, url: route.url, policy });
    }
  });

  app.addHook("onRequest", async (request, reply) => {
    try {
      if (request.is404) return deny(reply, 404, "unmatched");
      const routeUrl = request.routeOptions.url;
      const recorded = routeUrl === undefined ? undefined : table.get(`${request.method} ${routeUrl}`);
      if (!recorded) return deny(reply, 404, "unmatched");
      let entry: PolicyEntry | undefined;
      if (recorded.policy === "framework") {
        const pathname = new URL(request.url, input.origin).pathname;
        entry = matchFrameworkEntry(request.method, pathname.slice(BASE_PATH.length));
      } else {
        const method = request.method === "HEAD" ? "GET" : request.method;
        entry = HARNESS_ROUTES.find((r) => r.method === method && r.path === routeUrl);
        if (entry && entry.policy !== recorded.policy) entry = undefined;
      }
      if (!entry) return deny(reply, 404, "unmatched");

      if (entry.policy === "export") {
        const header = request.headers.authorization;
        const presented =
          typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : undefined;
        if (presented !== undefined) {
          const digest = createHash("sha256").update(presented).digest();
          if (timingSafeEqual(digest, input.exportCredentialSha256)) {
            reply.header(GATE_HEADER, "allow");
            return;
          }
        }
        return deny(reply, 401, "export_credential_required");
      }

      const session = (await auth.api.getSession({ headers: webHeaders(request) })) as
        | { session: { id: string } }
        | null;
      let state: ContextState | "invalid" = "none";
      if (session) {
        const row = await db
          .selectFrom("session_security_context")
          .select(["context", "last_activity_at"])
          .where("session_id", "=", session.session.id)
          .executeTakeFirst();
        if (
          !row ||
          !(STATES as readonly string[]).includes(row.context) ||
          Date.now() - new Date(row.last_activity_at).getTime() > IDLE_LIMIT_MS
        ) {
          state = "invalid";
        } else {
          state = row.context as ContextState;
        }
      }
      const allowed =
        state === "invalid" ? entry.allowWithoutContext === true : entry.allow.includes(state);
      if (!allowed) return deny(reply, 401, state === "invalid" ? "context_invalid" : "context_not_allowed");
      reply.header(GATE_HEADER, "allow");
    } catch {
      return deny(reply, 500, "gate_error");
    }
  });

  app.get("/api/health", { config: { policy: "public" } }, async () => ({ status: "ok" }));
  app.get("/api/owner-probe", { config: { policy: "owner" } }, async () => ({ owner: true }));
  app.get("/api/export-probe", { config: { policy: "export" } }, async () => ({ export: true }));
  const methods = [...new Set(runtime.map((e) => e.method))].sort();
  await app.register(async (scope) => {
    mountAuth(scope, auth, db, methods, { gated: true, switches: input.switches, origin: input.origin });
  });
  await app.ready();
  return { app, routes: [...table.values()] };
}

/** A gate-less mount of the same framework instance (loopback only). */
export async function buildOpenApp(input: {
  auth: Auth;
  db: Kysely<any>;
  switches: Switches;
  origin: string;
}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  const methods = [...new Set(frameworkEndpoints(input.auth.api as never).map((e) => e.method))].sort();
  await app.register(async (scope) => {
    mountAuth(scope, input.auth, input.db, methods, {
      gated: false,
      switches: input.switches,
      origin: input.origin,
    });
  });
  await app.ready();
  return app;
}

// ---------------------------------------------------------------------------
// Server entry (spawned by checks.ts; secrets arrive in the environment of
// the child process only and are never written anywhere).

async function main(): Promise<void> {
  const env = process.env;
  const switches = readSwitches(env);
  const ports = {
    gated: Number(env.PORT_GATED),
    open: Number(env.PORT_OPEN),
    openSecure: Number(env.PORT_OPEN_SECURE),
  };
  const origin = `http://127.0.0.1:${ports.gated}`;
  const secret = env.HARNESS_SECRET;
  const databaseUrl = env.HARNESS_DATABASE_URL;
  const exportDigestHex = env.HARNESS_EXPORT_SHA256;
  if (!secret || !databaseUrl || !exportDigestHex) throw new Error("missing harness environment");
  const { db } = openDatabase(databaseUrl, switches.barriers);
  const auth = createAuth(db, { secret, baseURL: origin }, switches);
  const authSecure = createAuth(db, { secret, baseURL: origin, useSecureCookies: true }, switches);
  const gated = await buildGatedApp({
    auth,
    db,
    switches,
    origin,
    exportCredentialSha256: Buffer.from(exportDigestHex, "hex"),
  });
  const open = await buildOpenApp({ auth, db, switches, origin });
  const openSecure = await buildOpenApp({ auth: authSecure, db, switches, origin });
  await gated.app.listen({ host: "127.0.0.1", port: ports.gated });
  await open.listen({ host: "127.0.0.1", port: ports.open });
  await openSecure.listen({ host: "127.0.0.1", port: ports.openSecure });
  process.stdout.write(
    `${JSON.stringify({
      ready: true,
      switches,
      routes: gated.routes,
      framework: frameworkEndpoints(auth.api as never),
      coverage: policyCoverage(frameworkEndpoints(auth.api as never), FRAMEWORK_POLICY_MAP),
    })}\n`,
  );
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    process.stderr.write(`harness server failed: ${error instanceof Error ? error.message : "unknown"}\n`);
    process.exit(1);
  });
}
