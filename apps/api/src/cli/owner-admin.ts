// The admin CLI's commands (story 7.1; AD-14, AD-22, Owner Decision 4). Every
// credential action runs here, in-process, through Better Auth's supported
// server APIs (`auth.api`, `auth.$context`'s `password` and `internalAdapter`,
// and `runWithTransaction` from `@better-auth/core/context`); there is no
// HTTP route for any of them and no admin plugin.
//
// Safety rules (Design Notes "CLI safety"):
// - Every command that touches an existing Owner revokes all their sessions
//   first and last, the last in `finally`; stamps go with their sessions
//   (cascade). The CLI's own sessions are created without a stamp, never
//   printed or persisted, and revoked by that last step.
// - `owner create` writes the user and the credential in one transaction; the
//   unique index on `user` decides concurrent runs. Any later failure deletes
//   the user (everything else cascades), so the outcome is a fully enrolled
//   Owner or none.
// - `totp enrol` deletes the old factor first (1.7.29 refuses to re-enable a
//   verified one). An aborted enrolment leaves no usable factor, which fails
//   closed: the sign-in route refuses an account without one.
// - Backup codes are printed only after the TOTP code is verified. The
//   in-process verification goes through the same hooks as HTTP: the code is
//   claimed, and no stamp is written (the request carries a session).
//
// Errors name the step that failed, never a value.
import {
  getCurrentAdapter,
  runWithTransaction,
} from "@better-auth/core/context";
import { makeSignature } from "better-auth/crypto";
import { sql, type Kysely } from "kysely";
import type { Auth } from "#api/adapters/auth/auth.js";
import { revokeCredentials } from "#api/adapters/auth/credential-marker.js";
import { isCommonPassword } from "./common-passwords.js";

/** The terminal: hidden secrets, visible lines, and output. */
export interface AdminIo {
  /** Reads a secret without echoing it. */
  secret(prompt: string): Promise<string>;
  /** Reads one visible line. */
  line(prompt: string): Promise<string>;
  /** Writes to the terminal, never to a log. */
  print(text: string): void;
}

/** A command failure; the message names the step, never a value. */
export class AdminError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "AdminError";
  }
}

export interface AdminDeps {
  readonly auth: Auth;
  /** The admin role's connection (auth tables; site_state for post-restore). */
  readonly db: Kysely<unknown>;
  readonly io: AdminIo;
}

/** How many TOTP codes an enrolment accepts before it gives up. */
export const ENROLMENT_ATTEMPTS = 3;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOTP_CODE = /^[0-9]{6}$/;

interface Owner {
  readonly id: string;
  readonly email: string;
}

async function step<T>(name: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof AdminError) throw error;
    throw new AdminError(`${name} failed.`, { cause: error });
  }
}

async function findOwner({ db }: AdminDeps): Promise<Owner> {
  const { rows } = await step("Reading the Owner", () =>
    sql<Owner>`SELECT id, email FROM "user"`.execute(db),
  );
  if (rows.length !== 1) throw new AdminError("No Owner exists.");
  return rows[0];
}

/**
 * One revocation transaction (credential-marker.ts): advances the Owner's
 * credential marker under the exclusive lock, deletes their pending sign-in
 * challenges and their sessions (stamps cascade), so no sign-in started
 * against the credentials before it can finish after it.
 */
async function revokeAll({ db }: AdminDeps, userId: string): Promise<void> {
  await step("Revoking all sessions", () =>
    db.transaction().execute((trx) => revokeCredentials(trx, userId)),
  );
}

/** Runs `body` between two revocations of all the user's sessions. */
async function betweenRevocations<T>(
  deps: AdminDeps,
  userId: string,
  body: () => Promise<T>,
): Promise<T> {
  await revokeAll(deps, userId);
  let failure: unknown;
  try {
    return await body();
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    try {
      await revokeAll(deps, userId);
    } catch (error) {
      // The body's own failure, if any, is the one to report.
      if (failure === undefined) throw error;
    }
  }
}

/** Request headers carrying a new, unstamped CLI session's signed cookie. */
async function cliSession(
  { auth }: AdminDeps,
  userId: string,
): Promise<Headers> {
  return step("Opening a CLI session", async () => {
    const context = await auth.$context;
    const session = await context.internalAdapter.createSession(userId);
    const signature = await makeSignature(session.token, context.secret);
    const value = encodeURIComponent(`${session.token}.${signature}`);
    return new Headers({
      cookie: `${context.authCookies.sessionToken.name}=${value}`,
    });
  });
}

async function newPassword({ auth, io }: AdminDeps): Promise<string> {
  const context = await auth.$context;
  const { minPasswordLength, maxPasswordLength } = context.password.config;
  const password = await io.secret("New password: ");
  if (password.length < minPasswordLength) {
    throw new AdminError(
      `The password must be at least ${minPasswordLength} characters.`,
    );
  }
  if (password.length > maxPasswordLength) {
    throw new AdminError(
      `The password must be at most ${maxPasswordLength} characters.`,
    );
  }
  if (isCommonPassword(password)) {
    throw new AdminError(
      "This password is on the list of the most common ones. Choose another.",
    );
  }
  if ((await io.secret("Repeat the new password: ")) !== password) {
    throw new AdminError("The passwords do not match.");
  }
  return password;
}

/** Asks for the Owner's current password and checks it. */
async function currentPassword(
  { auth, io }: AdminDeps,
  owner: Owner,
): Promise<string> {
  const password = await io.secret("Current Owner password: ");
  const valid = await step("Checking the password", async () => {
    const context = await auth.$context;
    const accounts = await context.internalAdapter.findAccounts(owner.id);
    const hash = accounts.find(
      (account) => account.providerId === "credential",
    )?.password;
    if (!hash) return false;
    return context.password.verify({ hash, password });
  });
  if (!valid) throw new AdminError("The password is not correct.");
  return password;
}

/**
 * Starts a TOTP enrolment in a CLI session, prints the otpauth URI, verifies
 * a code from the authenticator, then prints the backup codes. The factor is
 * usable only after the verification.
 */
async function enrol(
  deps: AdminDeps,
  userId: string,
  password: string,
): Promise<void> {
  const { auth, io } = deps;
  const headers = await cliSession(deps, userId);
  const enabled = await step("Starting the TOTP enrolment", () =>
    auth.api.enableTwoFactor({ body: { password }, headers }),
  );
  if (!("totpURI" in enabled) || !enabled.totpURI || !enabled.backupCodes) {
    throw new AdminError("Starting the TOTP enrolment failed.");
  }
  io.print(
    [
      "Add this account to your authenticator app (shown once):",
      "",
      `  ${enabled.totpURI}`,
      "",
    ].join("\n"),
  );
  let verified = false;
  for (let attempt = 1; attempt <= ENROLMENT_ATTEMPTS && !verified; attempt++) {
    const code = (await io.line("Code from the authenticator: ")).trim();
    if (!TOTP_CODE.test(code)) {
      io.print("A code is 6 digits.");
      continue;
    }
    verified = await auth.api.verifyTOTP({ body: { code }, headers }).then(
      () => true,
      (error: unknown) => {
        if (isInvalidCode(error)) return false;
        throw new AdminError("Verifying the TOTP code failed.", {
          cause: error,
        });
      },
    );
    if (!verified) io.print("That code was not accepted.");
  }
  if (!verified) throw new AdminError("No TOTP code was accepted.");
  printBackupCodes(io, enabled.backupCodes);
}

function isInvalidCode(error: unknown): boolean {
  const body = (error as { body?: { code?: unknown } } | null)?.body;
  return body?.code === "INVALID_CODE";
}

function printBackupCodes(io: AdminIo, codes: readonly string[]): void {
  io.print(
    [
      "Backup codes (shown once; each works once; store them offline):",
      "",
      ...codes.map((code) => `  ${code}`),
      "",
    ].join("\n"),
  );
}

export interface CreateOwnerInput {
  readonly email: string;
  readonly name: string;
}

/**
 * `owner create`: the one Owner, with a password, a verified TOTP factor and
 * backup codes; or, on any failure, no Owner at all.
 */
export async function createOwner(
  deps: AdminDeps,
  { email, name }: CreateOwnerInput,
): Promise<void> {
  const { auth, db, io } = deps;
  if (!EMAIL.test(email)) throw new AdminError("The email is not valid.");
  if (name.trim() === "") throw new AdminError("The name is empty.");
  const { rows: existing } = await step("Reading the Owner", () =>
    sql<{
      enabled: boolean | null;
    }>`SELECT "twoFactorEnabled" AS enabled FROM "user"`.execute(db),
  );
  if (existing.length > 0) {
    // A hard kill (SIGKILL, power loss) during an earlier `owner create` can
    // leave an Owner with a password but no factor; it cannot sign in.
    throw new AdminError(
      existing[0].enabled === true
        ? "An Owner already exists."
        : "An Owner exists without a second factor: run `totp enrol` to finish it.",
    );
  }
  const password = await newPassword(deps);
  const context = await auth.$context;
  const hash = await step("Hashing the password", () =>
    context.password.hash(password),
  );

  const userId = await step("Creating the Owner", () =>
    runWithTransaction(context.adapter, async () => {
      const user = await context.internalAdapter.createUser(
        { email, name: name.trim(), emailVerified: true },
        { method: "admin" },
      );
      await context.internalAdapter.linkAccount({
        userId: user.id,
        providerId: "credential",
        accountId: user.id,
        password: hash,
      });
      return user.id;
    }),
  ).catch((error: unknown) => {
    if (isUniqueViolation((error as { cause?: unknown }).cause)) {
      throw new AdminError("An Owner already exists.");
    }
    throw error;
  });

  try {
    await betweenRevocations(deps, userId, () => enrol(deps, userId, password));
  } catch (error) {
    await step("Removing the partly created Owner", () =>
      sql`DELETE FROM "user" WHERE id = ${userId}`.execute(db),
    );
    throw error;
  }
  io.print("The Owner is created and enrolled.");
}

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current; depth++) {
    if ((current as { code?: unknown }).code === "23505") return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/** `password set`: a new password; every session revoked. */
export async function setPassword(deps: AdminDeps): Promise<void> {
  const owner = await findOwner(deps);
  const password = await newPassword(deps);
  const context = await deps.auth.$context;
  const hash = await step("Hashing the password", () =>
    context.password.hash(password),
  );
  await betweenRevocations(deps, owner.id, () =>
    step("Setting the password", () =>
      context.internalAdapter.updatePassword(owner.id, hash),
    ),
  );
  deps.io.print("The password is set; every session was revoked.");
}

/**
 * `totp enrol`: replaces the TOTP factor (and with it the backup codes);
 * every session revoked.
 */
export async function enrolTotp(deps: AdminDeps): Promise<void> {
  const owner = await findOwner(deps);
  const password = await currentPassword(deps, owner);
  const context = await deps.auth.$context;
  await betweenRevocations(deps, owner.id, async () => {
    await step("Removing the old factor", () =>
      runWithTransaction(context.adapter, async () => {
        // The transaction's adapter: `context.adapter` itself would autocommit.
        const adapter = await getCurrentAdapter(context.adapter);
        await adapter.deleteMany({
          model: "twoFactor",
          where: [{ field: "userId", value: owner.id }],
        });
        await context.internalAdapter.updateUser(owner.id, {
          twoFactorEnabled: false,
        });
      }),
    );
    await enrol(deps, owner.id, password);
  });
  deps.io.print("The new factor is enrolled; every session was revoked.");
}

/** `backup-codes rotate`: a new set replaces the old; every session revoked. */
export async function rotateBackupCodes(deps: AdminDeps): Promise<void> {
  const owner = await findOwner(deps);
  const password = await currentPassword(deps, owner);
  await betweenRevocations(deps, owner.id, async () => {
    const headers = await cliSession(deps, owner.id);
    const generated = await step("Generating backup codes", () =>
      deps.auth.api.generateBackupCodes({ body: { password }, headers }),
    );
    printBackupCodes(deps.io, generated.backupCodes);
  });
  deps.io.print(
    "The old backup codes no longer work; every session was revoked.",
  );
}

/** `sessions revoke`: every session of the Owner, now. */
export async function revokeSessions(deps: AdminDeps): Promise<void> {
  const owner = await findOwner(deps);
  await revokeAll(deps, owner.id);
  deps.io.print("Every session was revoked.");
}

export interface PostRestoreInput {
  /** The content version the public site serves now (`version.json`). */
  readonly deployedVersion: number;
}

/**
 * `post-restore` (story 11.7; AD-21): what any database restore needs before
 * the API takes traffic again, in one transaction. Every session goes, and
 * every pending sign-in with it; a new `db_epoch` makes every editor tab
 * opened before the restore stale (412 `restored`); and `content_version`
 * moves above both the restored and the deployed version, so `deploy-site`
 * accepts the next build. It starts no build. Repeating it is safe.
 */
export async function postRestore(
  { db, io }: AdminDeps,
  { deployedVersion }: PostRestoreInput,
): Promise<void> {
  if (!Number.isSafeInteger(deployedVersion) || deployedVersion < 0) {
    throw new AdminError("The deployed version must be a whole number.");
  }
  const version = await step("The post-restore step", () =>
    db.transaction().execute(async (trx) => {
      // At most one Owner exists; a database restored to before `owner
      // create` has none, and so no session.
      const owners = await sql<{ id: string }>`SELECT id FROM "user"`.execute(
        trx,
      );
      for (const { id } of owners.rows) await revokeCredentials(trx, id);
      const { rows } = await sql<{ version: string }>`
        UPDATE site_state
           SET db_epoch = gen_random_uuid(),
               content_version =
                 greatest(content_version, ${deployedVersion}::bigint) + 1
        RETURNING content_version::text AS version
      `.execute(trx);
      if (rows.length !== 1) {
        throw new AdminError("The database holds no site state.");
      }
      return rows[0].version;
    }),
  );
  io.print(
    [
      `The content version is now ${version}; every session was revoked and every open editor is stale.`,
      "Nothing was rebuilt. Open the API, review the content, then press Rebuild site.",
    ].join("\n"),
  );
}
