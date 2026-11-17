// Production composition root (story 5.1): the security frame plus the
// production routes: `GET /api/health` (public) and the Project routes
// (owner, story 5.2). It never imports test code (src/testing/), statically or
// dynamically.
import type { FastifyInstance, FastifyPluginAsync } from "fastify";
import { createDatabase, type Database } from "#api/adapters/db/client.js";
import { buildApp } from "#api/adapters/http/app.js";
import { healthRoutes } from "#api/adapters/http/health.js";
import { serializeError, type LogStream } from "#api/adapters/http/logging.js";
import { RoutePolicyError } from "#api/adapters/http/policies.js";
import { projectRoutes } from "#api/adapters/http/projects.js";

export const DATABASE_URL_VARIABLE = "DATABASE_URL";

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

export interface ProductionDeps {
  readonly database: Database;
}

/** The production routes, under `/api`. Closing the app ends the pool. */
export function productionRoutes({
  database,
}: ProductionDeps): FastifyPluginAsync {
  return async (app) => {
    app.addHook("onClose", () => database.destroy());
    await app.register(healthRoutes, { prefix: "/api" });
    await app.register(projectRoutes({ database }), { prefix: "/api" });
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
  const database = createDatabase(databaseUrl(env));
  try {
    return await buildApp({
      routes: productionRoutes({ database }),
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
