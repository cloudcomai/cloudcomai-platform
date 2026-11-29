-- Creator Clicks 30-day recoverable channel deletion.
-- Existing deletion timestamps are authoritative; no timestamps are fabricated.
-- All changes are confined to Creator Clicks profile identity/lifecycle.

ALTER TABLE creator_clicks_profiles
    ADD COLUMN channel_id CHAR(36) NULL AFTER user_id,
    ADD COLUMN channel_delete_expires_at DATETIME NULL AFTER channel_deleted_at,
    ADD COLUMN channel_purged_at DATETIME NULL AFTER channel_delete_expires_at,
    ADD COLUMN channel_recovery_incomplete TINYINT(1) NOT NULL DEFAULT 0 AFTER channel_purged_at;

UPDATE creator_clicks_profiles
SET channel_id = UUID()
WHERE channel_id IS NULL;

UPDATE creator_clicks_profiles
SET channel_recovery_incomplete = 1
WHERE channel_deleted_at IS NOT NULL;

UPDATE creator_clicks_profiles
SET channel_delete_expires_at = DATE_ADD(channel_deleted_at, INTERVAL 30 DAY)
WHERE channel_deleted_at IS NOT NULL
  AND channel_delete_expires_at IS NULL;

ALTER TABLE creator_clicks_profiles
    MODIFY channel_id CHAR(36) NOT NULL,
    ADD UNIQUE KEY uq_creator_clicks_channel_id (channel_id),
    ADD KEY idx_creator_clicks_recovery_expiry (channel_deleted_at, channel_delete_expires_at);
