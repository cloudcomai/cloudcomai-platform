-- Creator Clicks post editing metadata and mixed-media manifests.
-- created_at is the immutable original publication timestamp; updated_at changes on edits.
ALTER TABLE creator_clicks_posts
    MODIFY content_type ENUM('text','image','video','mixed','voice','poll') NOT NULL,
    ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at;

-- Existing posts were not edited by this migration. Preserve their original publication time.
UPDATE creator_clicks_posts SET updated_at = created_at;
