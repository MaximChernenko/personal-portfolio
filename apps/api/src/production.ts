// Production composition root (story 5.1): the security frame plus the
// production routes: `GET /api/health` (public), the five Owner sign-in
// routes under `/api/auth` (public, story 7.1), the Project routes (owner,
// story 5.2; Preview, story 8.8), the site publication routes (owner, story
// 9.12), the media routes (owner, story 15.1), `GET /api/export` (export,
// story 9.6) with `GET /api/export/media/:id/:width` (export, story 15.2)
// and, when CMS_STATIC_DIR is set, the static CMS export (public, story 4.1). It never imports test
// code (src/testing/), statically or dynamically.
import { isWebOrigin } from "@portfolio/contracts";
import type { FastifyInstance, FastifyPluginAsync } from "fastify";
import type { Kysely } from "kysely";
import {
  authCookieNames,
  createAuth,
  type Auth,
  type AuthCookieNames,
} from "#api/adapters/auth/auth.js";
import { ownerSessionCheck } from "#api/adapters/auth/owner-session.js";
import { createDatabase, type Database } from "#api/adapters/db/client.js";
import {
  createGitHub,
  DEPLOY_ENVIRONMENTS,
  REPOSITORY_PATTERN,
  type DeployEnvironment,
  type GitHubPort,
} from "#api/adapters/github.js";
import {
  processImage,
  type ImageProcessor,
} from "#api/adapters/image-processing.js";
import {
  BUCKET_PATTERN,
  createMediaStorage,
  type MediaStorage,
} from "#api/adapters/media-storage.js";
import {
  createSiteVersion,
  type SiteAccessCredentials,
  type SiteVersionPort,
} from "#api/adapters/site-version.js";
import { buildApp } from "#api/adapters/http/app.js";
import { authRoutes } from "#api/adapters/http/auth-routes.js";
import {
  CmsStaticError,
  cmsStaticRoutes,
  loadCmsExport,
  type CmsFile,
} from "#api/adapters/http/cms-static.js";
import { parseDigest } from "#api/adapters/http/export-credential.js";
import { cvRoutes } from "#api/adapters/http/cv.js";
import { exportRoutes } from "#api/adapters/http/export.js";
import { healthRoutes } from "#api/adapters/http/health.js";
import { mediaRoutes } from "#api/adapters/http/media.js";
import { serializeError, type LogStream } from "#api/adapters/http/logging.js";
import {
  RoutePolicyError,
  type OwnerAuthenticated,
} from "#api/adapters/http/policies.js";
import { profileRoutes } from "#api/adapters/http/profile.js";
import { projectRoutes } from "#api/adapters/http/projects.js";
import { siteRoutes } from "#api/adapters/http/site.js";
import { createRemovalProbe } from "#api/adapters/removal-probe.js";
import type { Ask, CheckLimits } from "#api/domain/removal-check.js";

export const DATABASE_URL_VARIABLE = "DATABASE_URL";
export const API_COMMIT_VARIABLE = "API_COMMIT_SHA";
export const EXPORT_CREDENTIAL_DIGEST_VARIABLE = "EXPORT_CREDENTIAL_SHA256";
export const TRUST_PROXY_HOPS_VARIABLE = "TRUST_PROXY_HOPS";
export const CMS_STATIC_DIR_VARIABLE = "CMS_STATIC_DIR";
export const AUTH_SECRET_VARIABLE = "BETTER_AUTH_SECRET";
export const AUTH_ORIGIN_VARIABLE = "AUTH_ORIGIN";
export const PUBLIC_SITE_ORIGIN_VARIABLE = "PUBLIC_SITE_ORIGIN";
export const DEPLOY_ENVIRONMENT_VARIABLE = "DEPLOY_ENVIRONMENT";
export const GITHUB_REPOSITORY_VARIABLE = "GITHUB_REPOSITORY";
export const GITHUB_DISPATCH_TOKEN_VARIABLE = "GITHUB_DISPATCH_TOKEN";
export const SITE_ACCESS_CLIENT_ID_VARIABLE = "SITE_ACCESS_CLIENT_ID";
export const SITE_ACCESS_CLIENT_SECRET_VARIABLE = "SITE_ACCESS_CLIENT_SECRET";
export const MEDIA_BUCKET_VARIABLE = "MEDIA_BUCKET";
export const PORT_VARIABLE = "PORT";
export const HOST_VARIABLE = "HOST";

/** Startup failure for invalid configuration. Names the variable, never its value. */
export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigurationError";
  }
}

/**
 * DATABASE_URL, checked to start with postgres:// or postgresql:// (any case).
 * It is not parsed as a URL: pg accepts connection strings `new URL()`
 * rejects, such as an unencoded `%` in the password or a Unix socket
 * (`postgresql://u@/db?host=/run/postgresql`).
 */
export function databaseUrl(env: NodeJS.ProcessEnv): string {
  const value = env[DATABASE_URL_VARIABLE];
  if (!value) {
    throw new ConfigurationError(`${DATABASE_URL_VARIABLE} is not set.`);
  }
  if (!/^postgres(ql)?:\/\//i.test(value)) {
    throw new ConfigurationError(
      `${DATABASE_URL_VARIABLE} must be a postgres:// or postgresql:// URL.`,
    );
  }
  return value;
}

/**
 * API_COMMIT_SHA: the full commit the API was built from, 40 lowercase
 * hexadecimal characters (set by the deploy step, story 4.5). The export
 * envelope carries it.
 */
export function apiCommit(env: NodeJS.ProcessEnv): string {
  const value = env[API_COMMIT_VARIABLE];
  if (!value) {
    throw new ConfigurationError(`${API_COMMIT_VARIABLE} is not set.`);
  }
  if (!/^[0-9a-f]{40}$/.test(value)) {
    throw new ConfigurationError(
      `${API_COMMIT_VARIABLE} must be 40 lowercase hexadecimal characters.`,
    );
  }
  return value;
}

/**
 * EXPORT_CREDENTIAL_SHA256: the SHA-256 digest of the one export credential,
 * 64 lowercase hexadecimal characters, as 32 bytes. The credential itself is
 * configured nowhere in the API (story 9.6, Owner D1).
 */
export function exportCredentialDigest(env: NodeJS.ProcessEnv): Buffer {
  const value = env[EXPORT_CREDENTIAL_DIGEST_VARIABLE];
  if (!value) {
    throw new ConfigurationError(
      `${EXPORT_CREDENTIAL_DIGEST_VARIABLE} is not set.`,
    );
  }
  const digest = parseDigest(value);
  if (digest === undefined) {
    throw new ConfigurationError(
      `${EXPORT_CREDENTIAL_DIGEST_VARIABLE} must be 64 lowercase hexadecimal characters.`,
    );
  }
  return digest;
}

/** The least size of the auth secret, in bytes (UTF-8). */
export const AUTH_SECRET_MIN_BYTES = 32;

/**
 * BETTER_AUTH_SECRET: the auth secret, at least 32 bytes (story 7.1). It
 * signs session and challenge cookies, encrypts the TOTP secret and the
 * backup codes, and derives the replay guard's key. Generated, never typed
 * (README "Secret inventory").
 */
export function authSecret(env: NodeJS.ProcessEnv): string {
  const value = env[AUTH_SECRET_VARIABLE];
  if (!value) {
    throw new ConfigurationError(`${AUTH_SECRET_VARIABLE} is not set.`);
  }
  if (Buffer.byteLength(value, "utf8") < AUTH_SECRET_MIN_BYTES) {
    throw new ConfigurationError(
      `${AUTH_SECRET_VARIABLE} must be at least ${AUTH_SECRET_MIN_BYTES} bytes.`,
    );
  }
  return value;
}

/**
 * AUTH_ORIGIN: the origin the CMS and the API are served on (story 7.1), the
 * only origin Better Auth trusts. An `https://` origin with no path, query or
 * fragment; `http://` only for a loopback host (local development and
 * tests). Cookies are `Secure` and `__Secure-` prefixed on https.
 */
export function authOrigin(env: NodeJS.ProcessEnv): string {
  return originVariable(env, AUTH_ORIGIN_VARIABLE);
}

/**
 * PUBLIC_SITE_ORIGIN: the public site's origin (story 8.8, Owner D2), where
 * Preview's links that leave the previewed item go. Required, with the same
 * rule as AUTH_ORIGIN; it is configuration only, never derived from a request
 * header.
 */
export function publicSiteOrigin(env: NodeJS.ProcessEnv): string {
  return originVariable(env, PUBLIC_SITE_ORIGIN_VARIABLE);
}

/**
 * A required origin variable: lowercase `https://host[:port]` with no path,
 * query, fragment or credentials; `http://` only for a loopback host
 * (`isWebOrigin` in `packages/contracts`).
 */
function originVariable(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (!value) throw new ConfigurationError(`${name} is not set.`);
  if (!isWebOrigin(value)) {
    throw new ConfigurationError(
      `${name} must be an https:// origin (http:// only for a loopback host) with no path.`,
    );
  }
  return value;
}

/**
 * DEPLOY_ENVIRONMENT: the environment this API belongs to, `staging` or
 * `production` (story 19.1), and so the site its Publish deploys. Required,
 * with no default: an API that does not know where it runs must not start.
 */
export function deployEnvironment(env: NodeJS.ProcessEnv): DeployEnvironment {
  const value = env[DEPLOY_ENVIRONMENT_VARIABLE];
  if (!value) {
    throw new ConfigurationError(`${DEPLOY_ENVIRONMENT_VARIABLE} is not set.`);
  }
  const environment = DEPLOY_ENVIRONMENTS.find((name) => name === value);
  if (environment === undefined) {
    throw new ConfigurationError(
      `${DEPLOY_ENVIRONMENT_VARIABLE} must be ${DEPLOY_ENVIRONMENTS.join(" or ")}.`,
    );
  }
  return environment;
}

/**
 * GITHUB_REPOSITORY: the repository whose `deploy-site.yml` the API
 * dispatches and whose runs it reads, `owner/repo` (story 9.12). Run links
 * are built from it.
 */
export function githubRepository(env: NodeJS.ProcessEnv): string {
  const value = env[GITHUB_REPOSITORY_VARIABLE];
  if (!value) {
    throw new ConfigurationError(`${GITHUB_REPOSITORY_VARIABLE} is not set.`);
  }
  if (!REPOSITORY_PATTERN.test(value)) {
    throw new ConfigurationError(
      `${GITHUB_REPOSITORY_VARIABLE} must be owner/repo.`,
    );
  }
  return value;
}

/** A token or Access value: header-safe ASCII, no whitespace. */
const CREDENTIAL_VALUE = /^[A-Za-z0-9._-]{20,255}$/;

/**
 * GITHUB_DISPATCH_TOKEN: the fine-grained token (this repository only;
 * Actions: read and write) the API dispatches deploy-site and reads its
 * runs with (story 9.12, Owner D2). Held by the API only, from Secret
 * Manager; never logged or returned.
 */
export function githubDispatchToken(env: NodeJS.ProcessEnv): string {
  const value = env[GITHUB_DISPATCH_TOKEN_VARIABLE];
  if (!value) {
    throw new ConfigurationError(
      `${GITHUB_DISPATCH_TOKEN_VARIABLE} is not set.`,
    );
  }
  if (!CREDENTIAL_VALUE.test(value)) {
    throw new ConfigurationError(
      `${GITHUB_DISPATCH_TOKEN_VARIABLE} must be 20 to 255 letters, digits, '.', '_' or '-'.`,
    );
  }
  return value;
}

/**
 * SITE_ACCESS_CLIENT_ID and SITE_ACCESS_CLIENT_SECRET: the API's Cloudflare
 * Access service token, admitted only by its environment's `/version.json`
 * application (story 9.12, Owner D1; production's too, story 19.1). Both or
 * neither: neither means the public site is read without Access.
 */
export function siteAccess(
  env: NodeJS.ProcessEnv,
): SiteAccessCredentials | undefined {
  const clientId = env[SITE_ACCESS_CLIENT_ID_VARIABLE] ?? "";
  const clientSecret = env[SITE_ACCESS_CLIENT_SECRET_VARIABLE] ?? "";
  if (clientId === "" && clientSecret === "") return undefined;
  if (clientId === "" || clientSecret === "") {
    throw new ConfigurationError(
      `${SITE_ACCESS_CLIENT_ID_VARIABLE} and ${SITE_ACCESS_CLIENT_SECRET_VARIABLE} must be set together.`,
    );
  }
  for (const [name, value] of [
    [SITE_ACCESS_CLIENT_ID_VARIABLE, clientId],
    [SITE_ACCESS_CLIENT_SECRET_VARIABLE, clientSecret],
  ] as const) {
    if (!CREDENTIAL_VALUE.test(value)) {
      throw new ConfigurationError(
        `${name} must be 20 to 255 letters, digits, '.', '_' or '-'.`,
      );
    }
  }
  return { clientId, clientSecret };
}

/**
 * MEDIA_BUCKET: the private Cloud Storage bucket of the media assets (story
 * 15.1, AD-16). The API reaches it as the service account it runs as, so no
 * credential belongs to it.
 */
export function mediaBucket(env: NodeJS.ProcessEnv): string {
  const value = env[MEDIA_BUCKET_VARIABLE];
  if (!value) {
    throw new ConfigurationError(`${MEDIA_BUCKET_VARIABLE} is not set.`);
  }
  if (!BUCKET_PATTERN.test(value)) {
    throw new ConfigurationError(
      `${MEDIA_BUCKET_VARIABLE} must be a bucket name: 3 to 63 lowercase letters, digits, '-' or '_'.`,
    );
  }
  return value;
}

/**
 * TRUST_PROXY_HOPS: how many proxies in front of the API append to
 * `X-Forwarded-For`, a single digit 0–9; unset or empty means 0 (trust no
 * header). Set to the hop count measured on the host (story 4.1, README
 * "Staging"), never assumed.
 */
export function trustProxyHops(env: NodeJS.ProcessEnv): number {
  const value = env[TRUST_PROXY_HOPS_VARIABLE];
  if (value === undefined || value === "") return 0;
  if (!/^[0-9]$/.test(value)) {
    throw new ConfigurationError(
      `${TRUST_PROXY_HOPS_VARIABLE} must be a single digit from 0 to 9.`,
    );
  }
  return Number(value);
}

/**
 * CMS_STATIC_DIR: the directory of the static CMS export, loaded into memory.
 * Unset or empty serves no CMS (local API development and tests); set, it
 * must hold a servable export, or startup fails naming the variable and,
 * where there is one, the file.
 */
export async function cmsFiles(
  env: NodeJS.ProcessEnv,
): Promise<readonly CmsFile[]> {
  const dir = env[CMS_STATIC_DIR_VARIABLE];
  if (dir === undefined || dir === "") return [];
  try {
    return await loadCmsExport(dir);
  } catch (error) {
    if (error instanceof CmsStaticError) {
      throw new ConfigurationError(
        `${CMS_STATIC_DIR_VARIABLE} ${error.message}.`,
      );
    }
    throw new ConfigurationError(
      `${CMS_STATIC_DIR_VARIABLE} could not be read.`,
    );
  }
}

export interface ListenOptions {
  readonly port: number;
  readonly host: string;
}

/**
 * PORT (default 3001; an integer 1–65535) and HOST (default `localhost`; the
 * image sets `0.0.0.0`).
 */
export function listenOptions(env: NodeJS.ProcessEnv): ListenOptions {
  const port = env[PORT_VARIABLE] || "3001";
  if (!/^[1-9][0-9]{0,4}$/.test(port) || Number(port) > 65535) {
    throw new ConfigurationError(
      `${PORT_VARIABLE} must be an integer from 1 to 65535.`,
    );
  }
  return { port: Number(port), host: env[HOST_VARIABLE] || "localhost" };
}

/**
 * The rate limiter is on in every deployed environment (story 7.4; AD-14): a
 * code constant, never an environment switch. The admin CLI passes it too
 * (in-process calls are never throttled), and the throttling tests build the
 * app with this same constant.
 */
export const AUTH_RATE_LIMIT = true;

/** Better Auth and what the routes and the owner check need of it. */
export interface OwnerAuth {
  readonly auth: Auth;
  readonly origin: string;
  readonly cookies: AuthCookieNames;
  readonly ownerAuthenticated: OwnerAuthenticated;
  /** The database the auth routes read the credential marker from. */
  readonly db: Kysely<unknown>;
}

export interface OwnerAuthSettings {
  readonly secret: string;
  readonly origin: string;
  /** The rate limiter's switch: `AUTH_RATE_LIMIT` in production. */
  readonly rateLimit: boolean;
}

/** Better Auth on the API's database, with its cookie names and owner check. */
export async function ownerAuth(
  database: Database,
  { secret, origin, rateLimit }: OwnerAuthSettings,
): Promise<OwnerAuth> {
  const db = database.db as Kysely<unknown>;
  const auth = createAuth({ db, secret, origin, rateLimit });
  const cookies = await authCookieNames(auth);
  return {
    auth,
    origin,
    cookies,
    db,
    ownerAuthenticated: ownerSessionCheck({
      auth,
      db,
      sessionCookie: cookies.session,
    }),
  };
}

export interface ProductionDeps {
  readonly database: Database;
  readonly ownerAuth: OwnerAuth;
  /** The commit the API runs, for the export envelope. */
  readonly commit: string;
  /** PUBLIC_SITE_ORIGIN, for Preview and the publication status. */
  readonly publicSiteOrigin: string;
  /** deploy-site's dispatch and run reads (story 9.12). */
  readonly github: GitHubPort;
  /** The public site's served `version.json` (story 9.12). */
  readonly siteVersion: SiteVersionPort;
  /** One anonymous question to the public site (story 12.1). */
  readonly askSite: Ask;
  /** For tests: shorter pauses in a removal's check. */
  readonly removalCheckLimits?: CheckLimits;
  /** The private media bucket (story 15.1). */
  readonly mediaStorage: MediaStorage;
  /** For tests: a stand-in for the image processing. */
  readonly imageProcessor?: ImageProcessor;
  /** For tests: how long the status reuses external reads (default 10 s). */
  readonly siteCacheMs?: number;
  /** The static CMS files, served at the root; none by default. */
  readonly cms?: readonly CmsFile[];
}

/**
 * The production routes: the API under `/api`, the CMS files at the root.
 * Closing the app ends the pool.
 */
export function productionRoutes({
  database,
  ownerAuth: { auth, origin, cookies, db },
  commit,
  publicSiteOrigin,
  github,
  siteVersion,
  askSite,
  removalCheckLimits,
  mediaStorage,
  imageProcessor = processImage,
  siteCacheMs,
  cms = [],
}: ProductionDeps): FastifyPluginAsync {
  return async (app) => {
    app.addHook("onClose", () => database.destroy());
    await app.register(healthRoutes, { prefix: "/api" });
    await app.register(authRoutes({ auth, origin, cookies, db }), {
      prefix: "/api/auth",
    });
    await app.register(projectRoutes({ database, publicSiteOrigin, github }), {
      prefix: "/api",
    });
    await app.register(profileRoutes({ database, publicSiteOrigin, github }), {
      prefix: "/api",
    });
    await app.register(cvRoutes({ database }), { prefix: "/api" });
    await app.register(
      siteRoutes({
        database,
        github,
        siteVersion,
        askSite,
        checkLimits: removalCheckLimits,
        publicSiteOrigin,
        cacheMs: siteCacheMs,
      }),
      { prefix: "/api" },
    );
    await app.register(
      mediaRoutes({
        database,
        storage: mediaStorage,
        processImage: imageProcessor,
      }),
      { prefix: "/api" },
    );
    await app.register(
      exportRoutes({ database, commit, storage: mediaStorage }),
      { prefix: "/api" },
    );
    await app.register(cmsStaticRoutes(cms));
  };
}

export interface ProductionAppOptions {
  readonly env: NodeJS.ProcessEnv;
  readonly logStream?: LogStream;
}

export async function buildProductionApp({
  env,
  logStream,
}: ProductionAppOptions): Promise<FastifyInstance> {
  // Every variable is checked, and the CMS loaded, before the pool exists.
  const url = databaseUrl(env);
  const commit = apiCommit(env);
  const digest = exportCredentialDigest(env);
  const secret = authSecret(env);
  const origin = authOrigin(env);
  const siteOrigin = publicSiteOrigin(env);
  const environment = deployEnvironment(env);
  const repository = githubRepository(env);
  const token = githubDispatchToken(env);
  const access = siteAccess(env);
  const bucket = mediaBucket(env);
  const hops = trustProxyHops(env);
  const cms = await cmsFiles(env);
  const database = createDatabase(url);
  try {
    const auth = await ownerAuth(database, {
      secret,
      origin,
      rateLimit: AUTH_RATE_LIMIT,
    });
    return await buildApp({
      routes: productionRoutes({
        database,
        ownerAuth: auth,
        commit,
        publicSiteOrigin: siteOrigin,
        github: createGitHub({ repository, token, environment }),
        siteVersion: createSiteVersion({ origin: siteOrigin, access }),
        askSite: createRemovalProbe({ origin: siteOrigin }),
        mediaStorage: createMediaStorage({ bucket }),
        cms,
      }),
      exportCredentialDigest: digest,
      ownerAuthenticated: auth.ownerAuthenticated,
      csrfOrigin: origin,
      trustProxyHops: hops,
      logStream,
    });
  } catch (error) {
    await database.destroy();
    throw error;
  }
}

/**
 * The JSON line printed when startup fails. Only the errors we raise, which
 * name a route or a variable and never a value, keep their message; any other
 * error is reduced to the logging contract's fields.
 */
export function startupFailureLine(error: unknown): string {
  if (
    error instanceof RoutePolicyError ||
    error instanceof ConfigurationError
  ) {
    return JSON.stringify({ msg: error.message });
  }
  return JSON.stringify({ msg: "startup failed", err: serializeError(error) });
}

/** What `closeOnSignals` needs of a process. */
export interface SignalSource {
  once(signal: "SIGTERM" | "SIGINT", listener: () => void): unknown;
}

/**
 * On the first SIGTERM (Cloud Run's shutdown notice) or SIGINT, stops
 * accepting connections, lets in-flight requests finish and ends the pool
 * (`app.close()`), then calls `exit` with 0, or 1 when closing failed.
 */
export function closeOnSignals(
  app: Pick<FastifyInstance, "close" | "log">,
  source: SignalSource,
  exit: (code: number) => void,
): void {
  let closing = false;
  const close = (): void => {
    if (closing) return;
    closing = true;
    app.close().then(
      () => exit(0),
      (error: unknown) => {
        try {
          app.log.error({ err: error }, "shutdown failed");
        } catch {
          // Logging is best effort.
        }
        exit(1);
      },
    );
  };
  source.once("SIGTERM", close);
  source.once("SIGINT", close);
}
