// Better Auth integration (story 7.1; AD-14, AD-15). better-auth 1.7.29,
// pinned exactly, with only email/password and the two-factor plugin. Every
// choice that matters is written out, even where it is the framework default:
//
// - `disableSignUp`: no account is ever created over HTTP; even the
//   server-side `signUpEmail` refuses. The admin CLI creates the Owner.
// - `storeBackupCodes: 'encrypted'`: XChaCha20-Poly1305 under a key derived
//   from the auth secret. A database-only compromise reveals no code; the
//   database plus the secret does.
// - Sessions: server-side rows, `cookieCache` off, a fixed 12 h lifetime and
//   no refresh (`disableSessionRefresh`), so a session never outlives 12 h.
// - The origin check stays on in every environment (the framework skips it
//   under NODE_ENV=test unless told otherwise); the trusted origin is the
//   configured `AUTH_ORIGIN` only.
// - The client IP comes from one header that the HTTP mount sets from
//   Fastify's `request.ip` (auth-routes.ts); the mount never forwards a
//   client's copy, so the framework's rate limiter keys on the address
//   Fastify trusts. IPv6 addresses are grouped by /64 (the default, written
//   out).
// - Throttling (story 7.4): the rate limiter's switch is a required argument,
//   never an environment default. Production passes `true` (production.ts,
//   `AUTH_RATE_LIMIT`, a code constant); only the test root passes `false` by
//   default, and the throttling tests pass production's constant. Storage is
//   the `rateLimit` table (0008), so the limit holds across instances and
//   restarts; the framework's defaults are written out (100 requests per
//   10 s; its own rules: `/sign-in*` and `/two-factor/*` 3 per 10 s). The
//   framework prunes expired rows lazily, when a key's window resets.
//   The two-factor lockout is set explicitly at the framework defaults: 10
//   consecutive failed verifications lock the factor for 900 s.
// - Telemetry and the framework's console logger are off: its messages can
//   echo request values, and the logging contract (logging.ts) admits none.
//
// The hooks (hooks.ts) are the replay guard and the only MFA-stamp writer.
import { betterAuth } from "better-auth";
import { twoFactor } from "better-auth/plugins/two-factor";
import type { Kysely } from "kysely";
import { authHooks } from "./hooks.js";
import { deriveClaimKey } from "./totp-claim.js";

/** Where Better Auth's router lives; the HTTP mount forwards only five paths. */
export const AUTH_BASE_PATH = "/api/auth";

/** The one header the framework reads the client IP from (set by the mount). */
export const CLIENT_IP_HEADER = "x-portfolio-client-ip";

/** Fixed session lifetime, in seconds (AD-14 Option A: 12 h, no refresh). */
export const SESSION_LIFETIME_SECONDS = 12 * 60 * 60;

/**
 * The rate limiter's settings (story 7.4; AD-14): the framework defaults,
 * written out, with database storage. `enabled` comes from `createAuth`'s
 * required `rateLimit` argument.
 */
export const RATE_LIMIT_SETTINGS = {
  storage: "database",
  window: 10,
  max: 100,
} as const;

/** IPv6 addresses share a rate-limit bucket per /64 (the default). */
export const IPV6_SUBNET = 64;

/** The two-factor lockout (story 7.4; AD-14): the framework defaults. */
export const ACCOUNT_LOCKOUT = {
  enabled: true,
  maxFailedAttempts: 10,
  durationSeconds: 900,
} as const;

/** The issuer an authenticator app shows for the TOTP entry. */
export const TOTP_ISSUER = "Portfolio CMS";

export interface AuthConfig {
  /** The database the framework tables and the stamp live in. */
  readonly db: Kysely<unknown>;
  /** BETTER_AUTH_SECRET: at least 32 bytes, checked by the composition root. */
  readonly secret: string;
  /** AUTH_ORIGIN: the CMS/API origin, e.g. `https://cms.example.org`. */
  readonly origin: string;
  /**
   * Whether the rate limiter is on. Required: production passes
   * `AUTH_RATE_LIMIT` (`true`); there is no environment default.
   */
  readonly rateLimit: boolean;
}

export function createAuth({ db, secret, origin, rateLimit }: AuthConfig) {
  if (typeof rateLimit !== "boolean") {
    throw new Error("the rate-limit switch is required");
  }
  const hooks = authHooks({ db, claimKey: deriveClaimKey(secret) });
  return betterAuth({
    appName: TOTP_ISSUER,
    secret,
    baseURL: origin,
    basePath: AUTH_BASE_PATH,
    trustedOrigins: [origin],
    // `transaction: true`: the CLI's `runWithTransaction` is a real one.
    database: { db, type: "postgres", transaction: true },
    emailAndPassword: { enabled: true, disableSignUp: true },
    session: {
      expiresIn: SESSION_LIFETIME_SECONDS,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    },
    rateLimit: { enabled: rateLimit, ...RATE_LIMIT_SETTINGS },
    plugins: [
      twoFactor({
        issuer: TOTP_ISSUER,
        backupCodeOptions: { storeBackupCodes: "encrypted" },
        accountLockout: { ...ACCOUNT_LOCKOUT },
      }),
    ],
    hooks,
    advanced: {
      disableOriginCheck: false,
      ipAddress: {
        ipAddressHeaders: [CLIENT_IP_HEADER],
        ipv6Subnet: IPV6_SUBNET,
      },
    },
    telemetry: { enabled: false },
    logger: { disabled: true },
  });
}

export type Auth = ReturnType<typeof createAuth>;

export interface AuthCookieNames {
  /** The signed session cookie (`__Secure-` prefixed on https). */
  readonly session: string;
  /** The signed sign-in challenge cookie. */
  readonly twoFactor: string;
}

/** The cookie names this configuration uses, as the framework derives them. */
export async function authCookieNames(auth: Auth): Promise<AuthCookieNames> {
  const context = await auth.$context;
  return {
    session: context.authCookies.sessionToken.name,
    twoFactor: context.createAuthCookie("two_factor").name,
  };
}
