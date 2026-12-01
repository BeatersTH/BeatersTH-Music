ALTER TABLE routers ADD COLUMN last_seen INTEGER;
UPDATE routers SET last_seen=created_at WHERE last_seen IS NULL;
