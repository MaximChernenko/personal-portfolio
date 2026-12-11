// The `owner` policy's check (story 7.1; AD-14, AD-15): a request is the
// Owner's when its signed session cookie names a live Better Auth session
// that carries an MFA stamp. Only the session cookie is read, never the
// `Authorization` header (the export credential's), the query or the body;
// the framework verifies the cookie's signature, so a raw stored token does
// not authenticate (A3-4). A missing or unknown stamp is `false`; a database
// or framework error rejects, and the guard answers 500 without running the
// route.
import type { FastifyRequest } from "fastify";
import { sql, type Kysely } from "kysely";
import type { Auth } from "./auth.js";
import { allowedCookieHeader } from "./cookies.js";

/** Whether the request is the Owner's; rejects on any error. */
export type OwnerCheck = (request: FastifyRequest) => Promise<boolean>;

export interface OwnerCheckOptions {
  readonly auth: Auth;
  readonly db: Kysely<unknown>;
  /** The session cookie's name (`authCookieNames(auth).session`). */
  readonly sessionCookie: string;
}

const STAMP_METHODS: ReadonlySet<string> = new Set(["totp", "backup_code"]);

export function ownerSessionCheck({
  auth,
  db,
  sessionCookie,
}: OwnerCheckOptions): OwnerCheck {
  return async (request) => {
    const cookie = allowedCookieHeader(request.headers.cookie, [sessionCookie]);
    if (cookie === undefined) return false;
    const found = await auth.api.getSession({
      headers: new Headers({ cookie }),
    });
    if (!found) return false;
    const { rows } = await sql<{ method: string }>`
      SELECT method FROM session_mfa WHERE session_id = ${found.session.id}
    `.execute(db);
    return rows.length === 1 && STAMP_METHODS.has(rows[0].method);
  };
}
