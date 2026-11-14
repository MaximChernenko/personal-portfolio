-- Test-only table for the privilege, lock-wait and CONCURRENTLY fixtures.
CREATE TABLE fixture_item (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  label text NOT NULL
);
