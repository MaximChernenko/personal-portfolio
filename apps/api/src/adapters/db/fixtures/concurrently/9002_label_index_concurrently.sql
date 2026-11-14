-- migrate:no-transaction
CREATE INDEX CONCURRENTLY fixture_item_label_idx ON fixture_item (label);
