-- Creator Clicks audience, following approval, and per-post interaction permissions.
-- Additive and isolated: no chat, message, Moments, notification, or account tables
-- are altered. Defaults preserve the existing Creator Clicks behaviour.
--
-- Mixed visibility is represented by a discoverable channel plus per-post audience.
-- There is intentionally no channel-wide private/public switch in this milestone.

ALTER TABLE creator_clicks_profiles
    ADD COLUMN follow_policy ENUM('instant','approval') NOT NULL DEFAULT 'instant' AFTER category;

ALTER TABLE creator_clicks_posts
    ADD COLUMN audience ENUM('public','followers','private') NOT NULL DEFAULT 'public' AFTER body,
    ADD COLUMN reaction_policy ENUM('everyone','followers','disabled') NOT NULL DEFAULT 'everyone' AFTER audience,
    ADD COLUMN comment_policy ENUM('everyone','followers','disabled') NOT NULL DEFAULT 'everyone' AFTER reaction_policy,
    ADD COLUMN share_policy ENUM('everyone','followers','disabled') NOT NULL DEFAULT 'everyone' AFTER comment_policy,
    ADD COLUMN save_policy ENUM('everyone','followers','disabled') NOT NULL DEFAULT 'everyone' AFTER share_policy,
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
    KEY idx_creator_clicks_follow_requests_pair (follower_id, creator_id, status),
    KEY idx_creator_clicks_follow_requests_owner (creator_id, status, created_at),
    KEY idx_creator_clicks_follow_requests_follower (follower_id, status, updated_at),
    CONSTRAINT chk_creator_clicks_follow_request_no_self CHECK (follower_id <> creator_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Creator Clicks comments are independent of chat messages and chat storage.
CREATE TABLE IF NOT EXISTS creator_clicks_comments (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    post_id BIGINT UNSIGNED NOT NULL,
    author_id BIGINT UNSIGNED NOT NULL,
    body VARCHAR(1000) NOT NULL,
    edited_at DATETIME NULL,
    deleted_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_creator_clicks_comments_post (post_id, deleted_at, created_at, id),
    KEY idx_creator_clicks_comments_author (author_id, created_at),
    CONSTRAINT chk_creator_clicks_comment_body CHECK (CHAR_LENGTH(TRIM(body)) BETWEEN 1 AND 1000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Saved posts are private per-user references, never media copies or access grants.
CREATE TABLE IF NOT EXISTS creator_clicks_saved_posts (
    user_id BIGINT UNSIGNED NOT NULL,
    post_id BIGINT UNSIGNED NOT NULL,
    saved_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, post_id),
    KEY idx_creator_clicks_saved_posts_post (post_id, saved_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Share is a controlled post-link action; it does not create a copied media record.
-- Every shared-link open must re-check authentication and current post visibility.

-- Rollback (manual; only after confirming application code no longer references
-- these columns/tables):
-- DROP TABLE creator_clicks_saved_posts;
-- DROP TABLE creator_clicks_comments;
-- DROP TABLE creator_clicks_follow_requests;
-- ALTER TABLE creator_clicks_posts DROP INDEX idx_creator_clicks_posts_audience,
--   DROP COLUMN save_policy, DROP COLUMN share_policy, DROP COLUMN comment_policy,
--   DROP COLUMN reaction_policy, DROP COLUMN audience;
-- ALTER TABLE creator_clicks_profiles DROP COLUMN follow_policy;
