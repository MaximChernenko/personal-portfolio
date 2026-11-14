-- Baseline (story 1.7, AD-1, AD-3): schema privileges only, no tables.
-- Runs as portfolio_migrator, the owner of the database and therefore of the
-- public schema (pg_database_owner).

-- Only the owner and the roles granted below may use the public schema.
REVOKE ALL ON SCHEMA public FROM PUBLIC;

-- The API runtime role may resolve objects in public but never create them.
GRANT USAGE ON SCHEMA public TO portfolio_api;

-- Every table and sequence the migrator creates in public from now on gives the
-- runtime role DML and sequence use only: no DDL, TRUNCATE, REFERENCES or
-- TRIGGER. Tables reach portfolio_api only through these defaults.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO portfolio_api;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO portfolio_api;
