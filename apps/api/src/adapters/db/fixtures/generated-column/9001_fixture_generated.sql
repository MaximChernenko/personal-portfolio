-- Test-only schema for the DB type check (story 1.7, Decision 3): a STORED
-- generated column, written explicitly as AD-3 requires.
CREATE TABLE fixture_generated (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  price_cents integer NOT NULL,
  quantity integer NOT NULL,
  total_cents integer GENERATED ALWAYS AS (price_cents * quantity) STORED NOT NULL
);
