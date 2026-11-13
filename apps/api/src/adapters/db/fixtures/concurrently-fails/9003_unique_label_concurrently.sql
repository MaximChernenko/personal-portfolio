-- migrate:no-transaction
-- Fails on the duplicate labels (23505) and leaves an INVALID index behind.
CREATE UNIQUE INDEX CONCURRENTLY fixture_item_label_key ON fixture_item (label);
