// The trusted Better Auth hooks (story 7.1, AD-14): the TOTP replay guard and
// the only writer of the MFA stamp. Both act on the two verification
// endpoints only.
//
// - before (verify-totp, verify-backup-code): records on a per-request marker
//   whether the request arrived with a live session (re-verification or the
//   CLI's enrolment) or on the sign-in path, and on the sign-in path the
//   challenge user's credential marker (credential-marker.ts). On
//   verify-totp it then claims the
//   code (totp-claim.ts) for the user and factor the framework will verify
//   against, before the framework verifies it; a lost claim throws the same
//   `401 INVALID_CODE` as a wrong code, and a won claim is recorded on the
//   marker. Nothing is claimed when no user or factor resolves: the framework
//   refuses those requests itself.
// - after (verify-*, success, no incoming session, a new session): inserts the
//   one stamp of the new session (`session_mfa`), for TOTP only when this
//   request's marker holds a won claim for the session's user; then it
//   re-reads the credential marker, waiting for any revocation in progress,
//   and refuses with 401 when it changed. Any other successful sign-in-path
//   verification, a changed marker, or a failed insert deletes the new
//   session and throws, so no unstamped session is handed out from here and a
//   stamp never exists without its own verification. A completed sign-in also
//   removes the sessions that have expired, with the address and browser they
//   hold (story 19.2): nothing else would, short of an admin command.
//
// The marker is keyed by the request's auth context object, which Better
// Auth's dispatcher shares between the before hooks, the endpoint and the
// after hooks of one call, over HTTP and in-process alike. A missing marker
// fails closed.
import { APIError, createAuthMiddleware } from "better-auth/api";
import { TWO_FACTOR_ERROR_CODES } from "better-auth/plugins/two-factor";
import { sql, type Kysely } from "kysely";
import {
  readMarker,
  sameMarker,
  type CredentialMarker,
} from "./credential-marker.js";
import { claimTotpCode } from "./totp-claim.js";

export const VERIFY_TOTP_PATH = "/two-factor/verify-totp";
export const VERIFY_BACKUP_CODE_PATH = "/two-factor/verify-backup-code";
const TWO_FACTOR_COOKIE = "two_factor";
const TWO_FACTOR_MODEL = "twoFactor";

export type MfaMethod = "totp" | "backup_code";

interface Marker {
  /** The request arrived with a live session: no stamp may follow. */
  readonly incoming: boolean;
  /** The (user, factor) whose claim this request won, on verify-totp. */
  claimed?: { readonly userId: string };
  /** The challenge user's credential marker before verification. */
  credential?: CredentialMarker;
}

type AuthMiddlewareContext = Parameters<
  Parameters<typeof createAuthMiddleware>[0]
>[0];

function isVerifyPath(path: string | undefined): boolean {
  return path === VERIFY_TOTP_PATH || path === VERIFY_BACKUP_CODE_PATH;
}

function isLive(expiresAt: unknown): boolean {
  return new Date(expiresAt as string | Date).getTime() > Date.now();
}

/** The user of the live session the request's signed session cookie names. */
async function incomingSessionUser(
  ctx: AuthMiddlewareContext,
): Promise<string | undefined> {
  const token = await ctx.getSignedCookie(
    ctx.context.authCookies.sessionToken.name,
    ctx.context.secret,
  );
  if (!token) return undefined;
  const found = await ctx.context.internalAdapter.findSession(token);
  if (!found || !isLive(found.session.expiresAt)) return undefined;
  return found.user.id;
}

/** The user of the live sign-in challenge the signed `two_factor` cookie names. */
async function challengeUser(
  ctx: AuthMiddlewareContext,
): Promise<string | undefined> {
  const name = ctx.context.createAuthCookie(TWO_FACTOR_COOKIE).name;
  const identifier = await ctx.getSignedCookie(name, ctx.context.secret);
  if (!identifier) return undefined;
  const challenge =
    await ctx.context.internalAdapter.findVerificationValue(identifier);
  if (!challenge || !isLive(challenge.expiresAt)) return undefined;
  return challenge.value;
}

function succeeded(returned: unknown): boolean {
  if (returned === undefined || returned === null) return false;
  if (returned instanceof APIError) return false;
  if (returned instanceof Response) return returned.ok;
  return true;
}

function stampFailure(): APIError {
  return APIError.from("INTERNAL_SERVER_ERROR", {
    code: "MFA_STAMP_FAILED",
    message: "The second factor could not be recorded.",
  });
}

function credentialsChanged(): APIError {
  return APIError.from("UNAUTHORIZED", {
    code: "CREDENTIALS_CHANGED",
    message: "The credentials changed during sign-in.",
  });
}

interface NewSession {
  readonly session: { readonly id: string; readonly token: string };
  readonly user: { readonly id: string };
}

export interface AuthHooksOptions {
  /** The database the claim and the stamp are written to. */
  readonly db: Kysely<unknown>;
  /** The HMAC key of code digests (totp-claim.ts). */
  readonly claimKey: Buffer;
}

export function authHooks({ db, claimKey }: AuthHooksOptions) {
  const markers = new WeakMap<object, Marker>();

  const before = createAuthMiddleware(async (ctx) => {
    if (!isVerifyPath(ctx.path)) return;
    const sessionUser = await incomingSessionUser(ctx);
    const marker: Marker = { incoming: sessionUser !== undefined };
    markers.set(ctx.context, marker);
    // The user the framework will verify against: the session's, else the
    // challenge's (verify-two-factor.ts at v1.7.29).
    const userId = sessionUser ?? (await challengeUser(ctx));
    if (userId === undefined) return;
    // On the sign-in path, the credentials this verification started under
    // (credential-marker.ts); the after-hook checks them again.
    if (!marker.incoming) marker.credential = await readMarker(db, { userId });
    if (ctx.path !== VERIFY_TOTP_PATH) return;

    const code: unknown = (ctx.body as { code?: unknown } | undefined)?.code;
    if (typeof code !== "string") return;
    const factor = await ctx.context.adapter.findOne<{ id: string }>({
      model: TWO_FACTOR_MODEL,
      where: [{ field: "userId", value: userId }],
    });
    if (!factor) return;
    const won = await claimTotpCode(db, claimKey, {
      userId,
      twoFactorId: factor.id,
      code,
    });
    if (!won) {
      // Exactly what a wrong code answers.
      throw APIError.from("UNAUTHORIZED", TWO_FACTOR_ERROR_CODES.INVALID_CODE);
    }
    marker.claimed = { userId };
  });

  const after = createAuthMiddleware(async (ctx) => {
    if (!isVerifyPath(ctx.path)) return;
    if (!succeeded(ctx.context.returned)) return;
    const marker = markers.get(ctx.context);
    const fresh = ctx.context.newSession as NewSession | null | undefined;
    if (marker?.incoming === true) return;

    const method: MfaMethod =
      ctx.path === VERIFY_TOTP_PATH ? "totp" : "backup_code";
    const allowed =
      marker !== undefined &&
      fresh !== null &&
      fresh !== undefined &&
      (method === "backup_code" || marker.claimed?.userId === fresh.user.id);
    try {
      if (!allowed) throw stampFailure();
      await sql`
        INSERT INTO session_mfa (session_id, method)
        VALUES (${fresh.session.id}, ${method})
      `.execute(db);
      // A revocation since the before-hook: refuse (credential-marker.ts).
      const now = await readMarker(db, { userId: fresh.user.id, wait: true });
      if (!sameMarker(marker.credential, now)) throw credentialsChanged();
    } catch (error) {
      if (fresh) {
        await ctx.context.internalAdapter
          .deleteSession(fresh.session.token)
          .catch(() => undefined);
      }
      throw error instanceof APIError ? error : stampFailure();
    }
    // Housekeeping: it never fails a completed sign-in, and the next one
    // tries again.
    await sql`DELETE FROM "session" WHERE "expiresAt" <= ${new Date()}`
      .execute(db)
      .catch(() => undefined);
  });

  return { before, after };
}
