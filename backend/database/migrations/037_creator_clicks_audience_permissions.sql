-- Creator Clicks audience, following approval, and interaction permissions.
-- Additive and isolated: this migration does not alter chat, message, Moments,
-- notification, or account tables. Existing channels/posts retain public and
-- instant-follow behaviour through safe defaults.

ALTER TABLE creator_clicks_profiles
    ADD COLUMN channel_visibility ENUM('public','private') NOT NULL DEFAULT 'public' AFTER category,
    ADD COLUMN follow_policy ENUM('instant','approval') NOT NULL DEFAULT 'instant' AFTER channel_visibility;

ALTER TABLE creator_clicks_posts
    ADD COLUMN audience ENUM('public','followers','private') NOT NULL DEFAULT 'public' AFTER body,
    ADD COLUMN interaction_policy ENUM('everyone','followers','disabled') NOT NULL DEFAULT 'everyone' AFTER audience,
    ADD KEY idx_creator_clicks_posts_audience (audience, feed_expires_at, deleted_at);

CREATE TABLE IF NOT EXISTS creator_clicks_follow_requests (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    follower_id BIGINT UNSIGNED NOT NULL,
    creator_id BIGINT UNSIGNED NOT NULL,
    status ENUM('pending','approved','rejected','cancelled') NOT NULL DEFAULT 'pending',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    decided_at DATETIME NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_creator_clicks_follow_request (follower_id, creator_id),
    KEY idx_creator_clicks_follow_requests_owner (creator_id, status, created_at),
    KEY idx_creator_clicks_follow_requests_follower (follower_id, status, updated_at),
    CONSTRAINT chk_creator_clicks_follow_request_no_self CHECK (follower_id <> creator_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Rollback (manual, after confirming no application code depends on these fields):
-- DROP TABLE creator_clicks_follow_requests;
-- ALTER TABLE creator_clicks_posts DROP INDEX idx_creator_clicks_posts_audience,
--   DROP COLUMN interaction_policy, DROP COLUMN audience;
-- ALTER TABLE creator_clicks_profiles DROP COLUMN follow_policy, DROP COLUMN channel_visibility;
