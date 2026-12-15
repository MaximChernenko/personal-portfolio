// The security frame both composition roots use (story 5.1). It takes only the
// routes, the export credential's digest (required; story 9.6), the owner
// check (required; story 7.1), the CSRF origin (required; story 7.4), the number of trusted proxy hops (story 4.1)
// and, for tests, a log destination: no identity, policy map or override, so
// no root can weaken a policy.
import Fastify, {
  type FastifyInstance,
  type FastifyPluginAsync,
} from "fastify";
import {
  loggerOptions,
  redactChildBindings,
  type LogStream,
} from "./logging.js";
import { REQUEST_BODY_LIMIT_BYTES } from "@portfolio/contracts";
import { installRoutePolicies, type OwnerAuthenticated } from "./policies.js";
import {
  handleError,
  handleFrameworkError,
  installProblemHandling,
} from "./problem.js";
import { installSecurityHeaders } from "./security-headers.js";

export interface BuildAppOptions {
  readonly routes: FastifyPluginAsync;
  /** SHA-256 digest of the one export credential (32 bytes). */
  readonly exportCredentialDigest: Buffer;
  /**
   * The `owner` policy's check (story 7.1): the request carries a signed
   * session cookie of a live session with an MFA stamp. Required.
   */
  readonly ownerAuthenticated: OwnerAuthenticated;
  /**
   * AUTH_ORIGIN (story 7.4): the only `Origin` the CSRF guard lets a
   * state-changing request on an owner or auth route carry. Required.
   */
  readonly csrfOrigin: string;
  /**
   * Proxies in front of the API whose `X-Forwarded-For` entry is trusted
   * (story 4.1; AD-14): `request.ip` is the address that many hops back from
   * the socket. 0, the default, trusts no header and uses the socket address.
   * Above 0, Fastify also takes `request.host`/`hostname` from
   * `X-Forwarded-Host` and `request.protocol` from `X-Forwarded-Proto`; no
   * origin or security decision may be derived from those.
   */
  readonly trustProxyHops?: number;
  readonly logStream?: LogStream;
}

/**
 * Creates the instance with the logging contract, installs the route policies
 * (first, so the guard is the first `onRequest` hook and the recorder sees
 * every route), the problem handling and the security headers, then registers
 * `routes` and boots.
 * Rejects with a `RoutePolicyError` naming the first route without exactly one
 * valid policy.
 */
export async function buildApp({
  routes,
  exportCredentialDigest,
  ownerAuthenticated,
  csrfOrigin,
  trustProxyHops = 0,
  logStream,
}: BuildAppOptions): Promise<FastifyInstance> {
  if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0) {
    throw new Error("trustProxyHops must be a non-negative integer");
  }
  const app = Fastify({
    // Hop i is the socket peer (0) or the i-th `X-Forwarded-For` entry from
    // the right; the first untrusted hop is the client. A function, because
    // Fastify 5.12 treats a numeric `trustProxy` as trusting nothing.
    trustProxy:
      trustProxyHops > 0
        ? (_address: string, hop: number) => hop < trustProxyHops
        : false,
    logger: loggerOptions(logStream),
    // Fastify's default, set explicitly: the CMS checks a Save against the
    // same number before sending (contracts `REQUEST_BODY_LIMIT_BYTES`); a
    // larger body is refused with the 413 `payload_too_large` problem.
    bodyLimit: REQUEST_BODY_LIMIT_BYTES,
    frameworkErrors: handleFrameworkError,
    // A skip-override routes plugin must not replace the root error handler.
    allowErrorHandlerOverride: false,
  });
  redactChildBindings(app.log);
  installRoutePolicies(app, {
    exportCredentialDigest,
    ownerAuthenticated,
    csrfOrigin,
  });
  installProblemHandling(app);
  installSecurityHeaders(app);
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
