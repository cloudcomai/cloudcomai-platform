-- Stories, story views and selected group audiences inherit the owner's brand.
SET @stories_brand_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='stories' AND column_name='brand_id');
SET @stories_brand_sql=IF(@stories_brand_column=0,'ALTER TABLE stories ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 AFTER id','SELECT 1');
PREPARE brand_stmt FROM @stories_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @stories_brand_idx=(SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='stories' AND index_name='idx_stories_brand_owner_expiry');
SET @stories_brand_idx_sql=IF(@stories_brand_idx=0,'ALTER TABLE stories ADD INDEX idx_stories_brand_owner_expiry (brand_id,user_id,expires_at,id)','SELECT 1');
PREPARE brand_stmt FROM @stories_brand_idx_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;

SET @story_views_brand_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='story_views' AND column_name='brand_id');
SET @story_views_brand_sql=IF(@story_views_brand_column=0,'ALTER TABLE story_views ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 FIRST','SELECT 1');
PREPARE brand_stmt FROM @story_views_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @story_views_brand_idx=(SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='story_views' AND index_name='idx_story_views_brand_viewer');
SET @story_views_brand_idx_sql=IF(@story_views_brand_idx=0,'ALTER TABLE story_views ADD INDEX idx_story_views_brand_viewer (brand_id,viewer_id,story_id)','SELECT 1');
PREPARE brand_stmt FROM @story_views_brand_idx_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;

SET @story_groups_brand_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='story_groups' AND column_name='brand_id');
SET @story_groups_brand_sql=IF(@story_groups_brand_column=0,'ALTER TABLE story_groups ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 FIRST','SELECT 1');
PREPARE brand_stmt FROM @story_groups_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @story_groups_brand_idx=(SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='story_groups' AND index_name='idx_story_groups_brand_chat');
SET @story_groups_brand_idx_sql=IF(@story_groups_brand_idx=0,'ALTER TABLE story_groups ADD INDEX idx_story_groups_brand_chat (brand_id,chat_id,story_id)','SELECT 1');
PREPARE brand_stmt FROM @story_groups_brand_idx_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;

DROP TRIGGER IF EXISTS bi_stories_brand_scope;
CREATE TRIGGER bi_stories_brand_scope BEFORE INSERT ON stories FOR EACH ROW
SET NEW.brand_id=IF(
    (SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1) IS NOT NULL AND
    (@cloudcomai_brand_id IS NULL OR (SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1)=@cloudcomai_brand_id),
    (SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1),
    NULL
);
DROP TRIGGER IF EXISTS bu_stories_brand_scope;
CREATE TRIGGER bu_stories_brand_scope BEFORE UPDATE ON stories FOR EACH ROW
SET NEW.brand_id=IF((@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=OLD.brand_id) AND NEW.brand_id=OLD.brand_id AND (SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1)=OLD.brand_id,OLD.brand_id,NULL);

DROP TRIGGER IF EXISTS bi_story_views_brand_scope;
CREATE TRIGGER bi_story_views_brand_scope BEFORE INSERT ON story_views FOR EACH ROW
SET NEW.brand_id=IF(
    (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=(SELECT brand_id FROM stories WHERE id=NEW.story_id LIMIT 1)) AND
    (SELECT brand_id FROM stories WHERE id=NEW.story_id LIMIT 1)=
    (SELECT brand_id FROM users WHERE id=NEW.viewer_id LIMIT 1),
    (SELECT brand_id FROM stories WHERE id=NEW.story_id LIMIT 1),
    NULL
);
DROP TRIGGER IF EXISTS bu_story_views_brand_scope;
CREATE TRIGGER bu_story_views_brand_scope BEFORE UPDATE ON story_views FOR EACH ROW
SET NEW.brand_id=IF((@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=OLD.brand_id) AND NEW.brand_id=OLD.brand_id AND
    (SELECT brand_id FROM stories WHERE id=NEW.story_id LIMIT 1)=OLD.brand_id AND
    (SELECT brand_id FROM users WHERE id=NEW.viewer_id LIMIT 1)=OLD.brand_id,OLD.brand_id,NULL);

DROP TRIGGER IF EXISTS bi_story_groups_brand_scope;
CREATE TRIGGER bi_story_groups_brand_scope BEFORE INSERT ON story_groups FOR EACH ROW
SET NEW.brand_id=IF(
    (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=(SELECT brand_id FROM stories WHERE id=NEW.story_id LIMIT 1)) AND
    (SELECT brand_id FROM stories WHERE id=NEW.story_id LIMIT 1)=
    (SELECT brand_id FROM chats WHERE id=NEW.chat_id LIMIT 1),
    (SELECT brand_id FROM stories WHERE id=NEW.story_id LIMIT 1),
    NULL
);
DROP TRIGGER IF EXISTS bu_story_groups_brand_scope;
CREATE TRIGGER bu_story_groups_brand_scope BEFORE UPDATE ON story_groups FOR EACH ROW
SET NEW.brand_id=IF((@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=OLD.brand_id) AND NEW.brand_id=OLD.brand_id AND
    (SELECT brand_id FROM stories WHERE id=NEW.story_id LIMIT 1)=OLD.brand_id AND
    (SELECT brand_id FROM chats WHERE id=NEW.chat_id LIMIT 1)=OLD.brand_id,OLD.brand_id,NULL);
