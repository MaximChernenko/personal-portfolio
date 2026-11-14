-- Needs ACCESS EXCLUSIVE on fixture_item; the test holds a conflicting lock,
-- so this must fail with lock_timeout (55P03) instead of waiting.
ALTER TABLE fixture_item ADD COLUMN note text;
