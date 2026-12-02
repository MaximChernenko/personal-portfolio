// The security frame both composition roots use (story 5.1). It takes only the
// routes, the export credential's digest (required; story 9.6) and, for
// tests, a log destination: no authenticator, identity, policy map or
// override, so no root can weaken a policy.
import Fastify, {
  type FastifyInstance,
  type FastifyPluginAsync,
} from "fastify";
import {
  loggerOptions,
  redactChildBindings,
  type LogStream,
} from "./logging.js";
import { installRoutePolicies } from "./policies.js";
import {
  handleError,
  handleFrameworkError,
  installProblemHandling,
} from "./problem.js";

export interface BuildAppOptions {
  readonly routes: FastifyPluginAsync;
  /** SHA-256 digest of the one export credential (32 bytes). */
  readonly exportCredentialDigest: Buffer;
  readonly logStream?: LogStream;
}

/**
 * Creates the instance with the logging contract, installs the route policies
 * (first, so the guard is the first `onRequest` hook and the recorder sees
 * every route), the problem handling, then registers `routes` and boots.
 * Rejects with a `RoutePolicyError` naming the first route without exactly one
 * valid policy.
 */
export async function buildApp({
  routes,
  exportCredentialDigest,
  logStream,
}: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: loggerOptions(logStream),
    frameworkErrors: handleFrameworkError,
    // A skip-override routes plugin must not replace the root error handler.
    allowErrorHandlerOverride: false,
  });
  redactChildBindings(app.log);
  installRoutePolicies(app, { exportCredentialDigest });
  installProblemHandling(app);
  // The same error handler one level down, around the routes. When sending a
  // handled error's problem fails in an `onSend` hook, Fastify moves to the
  // parent handler: that must be ours (which then writes the 500 problem to
  // the socket), not Fastify's default, which echoes the exception message.
  await app.register(async (scope) => {
    scope.setErrorHandler(handleError);
    await scope.register(routes);
  });
  await app.ready();
  return app;
}
