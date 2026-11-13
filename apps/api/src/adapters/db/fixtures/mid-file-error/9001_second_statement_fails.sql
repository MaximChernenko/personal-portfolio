-- The first statement succeeds, the second fails (42P01): the whole file and
-- its ledger row must roll back.
CREATE TABLE fixture_partial (id integer);
SELECT * FROM fixture_missing_table;
