-- Threaded Creator Clicks comments. Isolated from Chat message/thread storage.
-- Replies are limited to one level and must reference a top-level comment on the same post.
ALTER TABLE creator_clicks_comments
    ADD COLUMN parent_comment_id BIGINT UNSIGNED NULL AFTER post_id,
    ADD KEY idx_creator_clicks_comments_parent (post_id, parent_comment_id, deleted_at, id);

-- Rollback after application code no longer reads/writes replies:
-- ALTER TABLE creator_clicks_comments DROP INDEX idx_creator_clicks_comments_parent, DROP COLUMN parent_comment_id;
