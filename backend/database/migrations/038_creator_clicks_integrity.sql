-- Creator Clicks authorization and relationship integrity hardening.
-- Additive, idempotent in data effects, and isolated from Chat/Moments tables.
-- Apply after migration 037. No production migration is run by this change.

-- Keep only the newest pending request for each follower/creator pair before
-- enforcing a database-level single-pending-request invariant.
UPDATE creator_clicks_follow_requests r
INNER JOIN (
    SELECT follower_id, creator_id, MAX(id) AS keep_id
    FROM creator_clicks_follow_requests
    WHERE status='pending'
    GROUP BY follower_id, creator_id
) d ON d.follower_id=r.follower_id AND d.creator_id=r.creator_id
SET r.status='rejected', r.decided_at=UTC_TIMESTAMP(), r.updated_at=UTC_TIMESTAMP()
WHERE r.status='pending' AND r.id<>d.keep_id;

ALTER TABLE creator_clicks_follow_requests
    ADD COLUMN pending_slot TINYINT
        GENERATED ALWAYS AS (CASE WHEN status='pending' THEN 1 ELSE NULL END) STORED,
    ADD UNIQUE KEY uq_creator_clicks_one_pending_request (follower_id, creator_id, pending_slot);

-- Keep the approved relationship table authoritative and unique. Historical
-- approved requests are reconciled without creating duplicate follower rows.
INSERT IGNORE INTO creator_clicks_follows (follower_id, creator_id, created_at)
SELECT follower_id, creator_id, COALESCE(decided_at, created_at)
FROM creator_clicks_follow_requests
WHERE status='approved';

-- Explicit indexes support private Saved and comment pagination/moderation.
CREATE INDEX idx_creator_clicks_comments_post_cursor
    ON creator_clicks_comments (post_id, deleted_at, id);
CREATE INDEX idx_creator_clicks_saved_posts_user_cursor
    ON creator_clicks_saved_posts (user_id, saved_at, post_id);

CREATE TABLE IF NOT EXISTS creator_clicks_comment_reports (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    comment_id BIGINT UNSIGNED NOT NULL,
    reporter_id BIGINT UNSIGNED NOT NULL,
    reason VARCHAR(80) NOT NULL,
    details VARCHAR(500) NOT NULL DEFAULT '',
    status ENUM('pending','reviewed','dismissed','actioned') NOT NULL DEFAULT 'pending',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at DATETIME NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_creator_clicks_comment_reporter (comment_id, reporter_id),
    KEY idx_creator_clicks_comment_reports_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Rollback (only after application code no longer references these objects):
-- DROP TABLE creator_clicks_comment_reports;
-- ALTER TABLE creator_clicks_follow_requests
--   DROP INDEX uq_creator_clicks_one_pending_request, DROP COLUMN pending_slot;
-- DROP INDEX idx_creator_clicks_comments_post_cursor ON creator_clicks_comments;
-- DROP INDEX idx_creator_clicks_saved_posts_user_cursor ON creator_clicks_saved_posts;
