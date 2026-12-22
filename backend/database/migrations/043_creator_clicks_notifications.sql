-- Creator Clicks-only persisted notification ledger. Chat and Moments notification storage is untouched.
CREATE TABLE creator_clicks_notifications (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    recipient_id BIGINT UNSIGNED NOT NULL,
    actor_id BIGINT UNSIGNED NOT NULL,
    event_type VARCHAR(32) NOT NULL,
    post_id BIGINT UNSIGNED NULL,
    comment_id BIGINT UNSIGNED NULL,
    dedupe_key VARCHAR(190) NOT NULL,
    read_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_creator_clicks_notification_dedupe (dedupe_key),
    KEY idx_creator_clicks_notifications_recipient_unread (recipient_id, read_at, id),
    KEY idx_creator_clicks_notifications_recipient_created (recipient_id, created_at, id),
    KEY idx_creator_clicks_notifications_actor (actor_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
