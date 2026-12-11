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
//   client's copy, so the framework's rate limiter (on under
//   NODE_ENV=production, memory storage) keys on the address Fastify trusts.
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

/** The issuer an authenticator app shows for the TOTP entry. */
export const TOTP_ISSUER = "Portfolio CMS";

export interface AuthConfig {
  /** The database the framework tables and the stamp live in. */
  readonly db: Kysely<unknown>;
  /** BETTER_AUTH_SECRET: at least 32 bytes, checked by the composition root. */
  readonly secret: string;
  /** AUTH_ORIGIN: the CMS/API origin, e.g. `https://cms.example.org`. */
  readonly origin: string;
}

export function createAuth({ db, secret, origin }: AuthConfig) {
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
    plugins: [
      twoFactor({
        issuer: TOTP_ISSUER,
        backupCodeOptions: { storeBackupCodes: "encrypted" },
      }),
    ],
    hooks,
    advanced: {
      disableOriginCheck: false,
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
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
