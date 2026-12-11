-- Owner authentication (story 7.1; AD-3, AD-14, AD-15, AD-22). Runs as
-- portfolio_migrator in one transaction. Expand-only: new tables, no change
-- to any existing one.
--
-- Better Auth's tables are its own `compileMigrations()` output for the
-- configuration in src/adapters/auth/auth.ts at better-auth 1.7.29
-- (email/password + two-factor), reviewed and committed unchanged apart from
-- layout: `user`, `session`, `account`, `verification` and `twoFactor`, with
-- the framework's camelCase column names (its schema is authoritative for
-- these five tables; our own tables use snake_case). Every table that points
-- at `user` cascades from it, so deleting the Owner deletes every row of
-- theirs. The framework's runtime schema check compares these tables with its
-- configuration at the first auth call and refuses to run on a mismatch.
--
-- Additions of ours:
-- - user_single_owner: a unique index on a constant, so at most one user row
--   can ever exist; it decides concurrent `owner create` runs (Owner
--   Decision 4).
-- - session_mfa: the MFA stamp, one row per session, written only by the
--   trusted after-hook (hooks.ts) and cascading with its session (AD-14).
-- - totp_claim: the TOTP replay guard (totp-claim.ts, Owner Decision 1): a
--   claim per (user, factor, HMAC-SHA256 of the code), never the raw code,
--   cascading with the user and the factor.
--
-- Grants: the 0001 default privileges give portfolio_api full DML on every new
-- table, so all of it is revoked first and only what the five HTTP endpoints,
-- the owner check and the hooks use is granted back (README "Roles" lists each
-- grant with the test that needs it). portfolio_api never updates a user,
-- an account or a session, and only inserts stamps.
--
-- portfolio_admin (the admin CLI, AD-22) gets the auth tables and nothing
-- else: no content table, no sequence, no default privilege. The role must
-- exist before this migration runs (tooling/staging/provision.sh admin-role;
-- the test harness creates it like the other roles).

CREATE TABLE "user" (
  "id" text NOT NULL PRIMARY KEY,
  "name" text NOT NULL,
  "email" text NOT NULL UNIQUE,
  "emailVerified" boolean NOT NULL,
  "image" text,
  "createdAt" timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updatedAt" timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "twoFactorEnabled" boolean
);

CREATE TABLE "session" (
  "id" text NOT NULL PRIMARY KEY,
  "expiresAt" timestamptz NOT NULL,
  "token" text NOT NULL UNIQUE,
  "createdAt" timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updatedAt" timestamptz NOT NULL,
  "ipAddress" text,
  "userAgent" text,
  "userId" text NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE
);

CREATE TABLE "account" (
  "id" text NOT NULL PRIMARY KEY,
  "accountId" text NOT NULL,
  "providerId" text NOT NULL,
  "userId" text NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  "scope" text,
  "password" text,
  "createdAt" timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updatedAt" timestamptz NOT NULL
);

CREATE TABLE "verification" (
  "id" text NOT NULL PRIMARY KEY,
  "identifier" text NOT NULL,
  "value" text NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "createdAt" timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  "updatedAt" timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "twoFactor" (
  "id" text NOT NULL PRIMARY KEY,
  "secret" text NOT NULL,
  "backupCodes" text NOT NULL,
  "userId" text NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  "verified" boolean,
  "failedVerificationCount" integer,
  "lockedUntil" timestamptz
);

CREATE INDEX "session_userId_idx" ON "session" ("userId");
CREATE INDEX "account_userId_idx" ON "account" ("userId");
CREATE INDEX "verification_identifier_idx" ON "verification" ("identifier");
CREATE INDEX "twoFactor_secret_idx" ON "twoFactor" ("secret");
CREATE INDEX "twoFactor_userId_idx" ON "twoFactor" ("userId");

-- One Owner, ever: a second user row conflicts on the constant.
CREATE UNIQUE INDEX user_single_owner ON "user" ((true));

CREATE TABLE session_mfa (
  session_id text PRIMARY KEY REFERENCES "session" ("id") ON DELETE CASCADE,
  method text NOT NULL CHECK (method IN ('totp', 'backup_code')),
  verified_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE totp_claim (
  user_id text NOT NULL REFERENCES "user" ("id") ON DELETE CASCADE,
  two_factor_id text NOT NULL REFERENCES "twoFactor" ("id") ON DELETE CASCADE,
  code_mac bytea NOT NULL CHECK (octet_length(code_mac) = 32),
  claimed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, two_factor_id, code_mac)
);

CREATE INDEX totp_claim_two_factor_id_idx ON totp_claim (two_factor_id);

-- Lazy cleanup of expired claims (no job or worker): the claim path calls
-- this before each claim, as its own statement. It deletes only the given
-- factor's claims older than the 150 s TTL, which the claim statement could
-- already take over, so it changes no outcome. SECURITY DEFINER (owned by
-- portfolio_migrator) so that portfolio_api and portfolio_admin need no
-- DELETE on totp_claim and cannot release a live claim.
CREATE FUNCTION purge_expired_totp_claims(p_user_id text, p_two_factor_id text)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = pg_catalog, public
AS $$
BEGIN
  DELETE FROM public.totp_claim
   WHERE user_id = p_user_id
     AND two_factor_id = p_two_factor_id
     AND claimed_at < now() - interval '150 seconds';
END $$;

REVOKE EXECUTE ON FUNCTION purge_expired_totp_claims(text, text) FROM PUBLIC;

-- portfolio_api: start from nothing on every auth table.
REVOKE ALL ON "user", "session", "account", "verification", "twoFactor",
  session_mfa, totp_claim FROM portfolio_api;

-- Sign-in reads the user and the credential; the owner check reads both
-- through the session.
GRANT SELECT ON "user", "account" TO portfolio_api;
-- Sessions are created at verification, deleted at sign-out, when the
-- two-factor plugin replaces the first-factor session with a challenge, when
-- an expired one is read, and when the after-hook refuses a stamp. Never
-- updated (no refresh).
GRANT SELECT, INSERT, DELETE ON "session" TO portfolio_api;
-- Sign-in challenges and their attempt counters: created, read, consumed.
GRANT SELECT, INSERT, DELETE ON "verification" TO portfolio_api;
-- Verification reads the factor; backup-code consumption (compare-and-swap)
-- and the account lockout update their columns only.
GRANT SELECT ON "twoFactor" TO portfolio_api;
GRANT UPDATE ("backupCodes", "failedVerificationCount", "lockedUntil")
  ON "twoFactor" TO portfolio_api;
-- The stamp: written once by the after-hook, read by the owner check; it
-- disappears only with its session (cascade).
GRANT SELECT, INSERT ON session_mfa TO portfolio_api;
-- The claim statement: insert, or take over an expired claim. ON CONFLICT
-- reads the arbiter columns and the WHERE reads claimed_at, so SELECT covers
-- the table (digests only, never a code).
GRANT SELECT, INSERT (user_id, two_factor_id, code_mac), UPDATE (claimed_at)
  ON totp_claim TO portfolio_api;
GRANT EXECUTE ON FUNCTION purge_expired_totp_claims(text, text) TO portfolio_api;

-- portfolio_admin: the auth tables only.
GRANT USAGE ON SCHEMA public TO portfolio_admin;
GRANT SELECT, INSERT, UPDATE, DELETE ON "user", "twoFactor" TO portfolio_admin;
GRANT SELECT, INSERT, UPDATE ON "account" TO portfolio_admin;
GRANT SELECT, INSERT, DELETE ON "session" TO portfolio_admin;
-- Revocation also deletes the Owner's pending sign-in challenges and their
-- attempt counters (owner-admin.ts, revokeAll).
GRANT SELECT ("identifier", "value"), DELETE ON "verification" TO portfolio_admin;
GRANT SELECT, INSERT (user_id, two_factor_id, code_mac), UPDATE (claimed_at)
  ON totp_claim TO portfolio_admin;
-- The CLI's in-process enrolment verification claims through the same path.
GRANT EXECUTE ON FUNCTION purge_expired_totp_claims(text, text) TO portfolio_admin;
