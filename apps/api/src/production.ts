// Production composition root (story 5.1): the security frame plus the
// production routes: `GET /api/health` (public), the Project routes (owner,
// story 5.2) and `GET /api/export` (export, story 9.6). It never imports test
// code (src/testing/), statically or dynamically.
import type { FastifyInstance, FastifyPluginAsync } from "fastify";
import { createDatabase, type Database } from "#api/adapters/db/client.js";
import { buildApp } from "#api/adapters/http/app.js";
import { parseDigest } from "#api/adapters/http/export-credential.js";
import { exportRoutes } from "#api/adapters/http/export.js";
import { healthRoutes } from "#api/adapters/http/health.js";
import { serializeError, type LogStream } from "#api/adapters/http/logging.js";
import { RoutePolicyError } from "#api/adapters/http/policies.js";
import { projectRoutes } from "#api/adapters/http/projects.js";

export const DATABASE_URL_VARIABLE = "DATABASE_URL";
export const API_COMMIT_VARIABLE = "API_COMMIT_SHA";
export const EXPORT_CREDENTIAL_DIGEST_VARIABLE = "EXPORT_CREDENTIAL_SHA256";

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

export interface ProductionDeps {
  readonly database: Database;
  /** The commit the API runs, for the export envelope. */
  readonly commit: string;
}

/** The production routes, under `/api`. Closing the app ends the pool. */
export function productionRoutes({
  database,
  commit,
}: ProductionDeps): FastifyPluginAsync {
  return async (app) => {
    app.addHook("onClose", () => database.destroy());
    await app.register(healthRoutes, { prefix: "/api" });
    await app.register(projectRoutes({ database }), { prefix: "/api" });
    await app.register(exportRoutes({ database, commit }), { prefix: "/api" });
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
  // Every variable is checked before the pool exists.
  const url = databaseUrl(env);
  const commit = apiCommit(env);
  const digest = exportCredentialDigest(env);
  const database = createDatabase(url);
  try {
    return await buildApp({
      routes: productionRoutes({ database, commit }),
      exportCredentialDigest: digest,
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
