-- Staging database roles (story 4.1; AD-1, AD-3, AD-22; README "Staging").
-- Run by `tooling/staging/provision.sh neon` as the Neon project's owner role
-- (`neondb_owner`: CREATEROLE and CREATEDB, not a superuser), connected to the
-- project's default database. Idempotent: a re-run sets both passwords again
-- (rotation) and changes nothing else.
--
-- The roles are created here, in SQL, not in the Neon console: console roles
-- are members of `neon_superuser`, which the migration runner refuses and the
-- API runtime must not have. The passwords come from the environment through
-- psql's \getenv, never from this file, the command line or psql's history.
\set ON_ERROR_STOP on
\set QUIET on
\getenv migrator_password PORTFOLIO_MIGRATOR_PASSWORD
\getenv api_password PORTFOLIO_API_PASSWORD
\if :{?migrator_password}
\else
DO $$ BEGIN RAISE EXCEPTION 'PORTFOLIO_MIGRATOR_PASSWORD is not set'; END $$;
\endif
\if :{?api_password}
\else
DO $$ BEGIN RAISE EXCEPTION 'PORTFOLIO_API_PASSWORD is not set'; END $$;
\endif

-- The migrator owns the database and every object the migrations create; the
-- API reaches tables only through the grants in apps/api/migrations.
SELECT 'CREATE ROLE portfolio_migrator'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'portfolio_migrator')
\gexec
SELECT 'CREATE ROLE portfolio_api'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'portfolio_api')
\gexec
ALTER ROLE portfolio_migrator LOGIN NOCREATEDB NOCREATEROLE PASSWORD :'migrator_password';
ALTER ROLE portfolio_api LOGIN NOCREATEDB NOCREATEROLE PASSWORD :'api_password';

-- CREATE DATABASE ... OWNER needs the right to SET ROLE to the owner, which a
-- CREATEROLE creator does not get by default (PostgreSQL 16+). It is granted
-- for this script only and revoked at the end.
GRANT portfolio_migrator TO CURRENT_USER WITH INHERIT FALSE, SET TRUE;
SELECT 'CREATE DATABASE portfolio OWNER portfolio_migrator'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'portfolio')
\gexec
-- PostgreSQL grants TEMP (and, before 15, CREATE) on a new database to
-- PUBLIC; without this revoke portfolio_api could create temporary tables
-- (README "Database > Roles"). Only the owner can revoke it.
SET ROLE portfolio_migrator;
REVOKE TEMP, CREATE ON DATABASE portfolio FROM PUBLIC;
RESET ROLE;
REVOKE portfolio_migrator FROM CURRENT_USER;

-- Fail unless both roles are plain: no superuser, CREATEDB, CREATEROLE,
-- replication or RLS bypass, and no membership in any role (neon_superuser
-- included). PUBLIC keeps only CONNECT on the database.
DO $$
DECLARE
  bad text;
BEGIN
  SELECT string_agg(r.rolname, ', ') INTO bad
  FROM pg_roles r
  WHERE r.rolname IN ('portfolio_migrator', 'portfolio_api')
    AND (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication
         OR r.rolbypassrls OR NOT r.rolcanlogin
         OR EXISTS (SELECT FROM pg_auth_members m WHERE m.member = r.oid));
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'roles are not plain login roles: %', bad;
  END IF;
  IF has_database_privilege('public', 'portfolio', 'TEMP')
     OR has_database_privilege('public', 'portfolio', 'CREATE') THEN
    RAISE EXCEPTION 'PUBLIC still has TEMP or CREATE on portfolio';
  END IF;
  IF (SELECT pg_get_userbyid(datdba) FROM pg_database
      WHERE datname = 'portfolio') <> 'portfolio_migrator' THEN
    RAISE EXCEPTION 'portfolio is not owned by portfolio_migrator';
  END IF;
END $$;
\echo 'Roles portfolio_migrator and portfolio_api and database portfolio are provisioned.'
