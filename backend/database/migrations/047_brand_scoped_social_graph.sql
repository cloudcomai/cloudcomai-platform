-- Social relationships and visibility controls must never cross brand boundaries.
SET @friend_brand_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='friend_requests' AND column_name='brand_id');
SET @friend_brand_sql=IF(@friend_brand_column=0,'ALTER TABLE friend_requests ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 AFTER id','SELECT 1');
PREPARE brand_stmt FROM @friend_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @friend_requester_idx=(SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='friend_requests' AND index_name='idx_friend_requests_brand_requester');
SET @friend_requester_sql=IF(@friend_requester_idx=0,'ALTER TABLE friend_requests ADD INDEX idx_friend_requests_brand_requester (brand_id,requester_id,status,id)','SELECT 1');
PREPARE brand_stmt FROM @friend_requester_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @friend_recipient_idx=(SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='friend_requests' AND index_name='idx_friend_requests_brand_recipient');
SET @friend_recipient_sql=IF(@friend_recipient_idx=0,'ALTER TABLE friend_requests ADD INDEX idx_friend_requests_brand_recipient (brand_id,recipient_id,status,id)','SELECT 1');
PREPARE brand_stmt FROM @friend_recipient_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;

SET @blocks_brand_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='user_blocks' AND column_name='brand_id');
SET @blocks_brand_sql=IF(@blocks_brand_column=0,'ALTER TABLE user_blocks ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 FIRST','SELECT 1');
PREPARE brand_stmt FROM @blocks_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @blocks_brand_idx=(SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='user_blocks' AND index_name='idx_user_blocks_brand_pair');
SET @blocks_brand_idx_sql=IF(@blocks_brand_idx=0,'ALTER TABLE user_blocks ADD INDEX idx_user_blocks_brand_pair (brand_id,user_id,blocked_user_id)','SELECT 1');
PREPARE brand_stmt FROM @blocks_brand_idx_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;

SET @trusted_brand_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='trusted_users' AND column_name='brand_id');
SET @trusted_brand_sql=IF(@trusted_brand_column=0,'ALTER TABLE trusted_users ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 FIRST','SELECT 1');
PREPARE brand_stmt FROM @trusted_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @trusted_brand_idx=(SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='trusted_users' AND index_name='idx_trusted_users_brand_pair');
SET @trusted_brand_idx_sql=IF(@trusted_brand_idx=0,'ALTER TABLE trusted_users ADD INDEX idx_trusted_users_brand_pair (brand_id,owner_user_id,trusted_user_id)','SELECT 1');
PREPARE brand_stmt FROM @trusted_brand_idx_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;

SET @story_hidden_brand_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='user_story_hidden_contacts' AND column_name='brand_id');
SET @story_hidden_brand_sql=IF(@story_hidden_brand_column=0,'ALTER TABLE user_story_hidden_contacts ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 FIRST','SELECT 1');
PREPARE brand_stmt FROM @story_hidden_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @story_hidden_brand_idx=(SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='user_story_hidden_contacts' AND index_name='idx_story_hidden_brand_pair');
SET @story_hidden_brand_idx_sql=IF(@story_hidden_brand_idx=0,'ALTER TABLE user_story_hidden_contacts ADD INDEX idx_story_hidden_brand_pair (brand_id,user_id,hidden_user_id)','SELECT 1');
PREPARE brand_stmt FROM @story_hidden_brand_idx_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;

SET @public_hidden_brand_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='public_chat_hidden_users' AND column_name='brand_id');
SET @public_hidden_brand_sql=IF(@public_hidden_brand_column=0,'ALTER TABLE public_chat_hidden_users ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 FIRST','SELECT 1');
PREPARE brand_stmt FROM @public_hidden_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @public_hidden_brand_idx=(SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='public_chat_hidden_users' AND index_name='idx_public_chat_hidden_brand_pair');
SET @public_hidden_brand_idx_sql=IF(@public_hidden_brand_idx=0,'ALTER TABLE public_chat_hidden_users ADD INDEX idx_public_chat_hidden_brand_pair (brand_id,user_id,hidden_user_id)','SELECT 1');
PREPARE brand_stmt FROM @public_hidden_brand_idx_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;

DROP TRIGGER IF EXISTS bi_friend_requests_brand_scope;
CREATE TRIGGER bi_friend_requests_brand_scope BEFORE INSERT ON friend_requests FOR EACH ROW
SET NEW.brand_id=IF(((SELECT brand_id FROM users WHERE id=NEW.requester_id LIMIT 1)=(SELECT brand_id FROM users WHERE id=NEW.recipient_id LIMIT 1)) AND (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=((SELECT brand_id FROM users WHERE id=NEW.requester_id LIMIT 1))),(SELECT brand_id FROM users WHERE id=NEW.requester_id LIMIT 1),NULL);
DROP TRIGGER IF EXISTS bu_friend_requests_brand_scope;
CREATE TRIGGER bu_friend_requests_brand_scope BEFORE UPDATE ON friend_requests FOR EACH ROW
SET NEW.brand_id=IF((NEW.brand_id=OLD.brand_id AND (SELECT brand_id FROM users WHERE id=NEW.requester_id LIMIT 1)=OLD.brand_id AND (SELECT brand_id FROM users WHERE id=NEW.recipient_id LIMIT 1)=OLD.brand_id) AND (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=OLD.brand_id),OLD.brand_id,NULL);

DROP TRIGGER IF EXISTS bi_user_blocks_brand_scope;
CREATE TRIGGER bi_user_blocks_brand_scope BEFORE INSERT ON user_blocks FOR EACH ROW
SET NEW.brand_id=IF(((SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1)=(SELECT brand_id FROM users WHERE id=NEW.blocked_user_id LIMIT 1)) AND (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=((SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1))),(SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1),NULL);
DROP TRIGGER IF EXISTS bu_user_blocks_brand_scope;
CREATE TRIGGER bu_user_blocks_brand_scope BEFORE UPDATE ON user_blocks FOR EACH ROW
SET NEW.brand_id=IF((NEW.brand_id=OLD.brand_id AND (SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1)=OLD.brand_id AND (SELECT brand_id FROM users WHERE id=NEW.blocked_user_id LIMIT 1)=OLD.brand_id) AND (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=OLD.brand_id),OLD.brand_id,NULL);

DROP TRIGGER IF EXISTS bi_trusted_users_brand_scope;
CREATE TRIGGER bi_trusted_users_brand_scope BEFORE INSERT ON trusted_users FOR EACH ROW
SET NEW.brand_id=IF(((SELECT brand_id FROM users WHERE id=NEW.owner_user_id LIMIT 1)=(SELECT brand_id FROM users WHERE id=NEW.trusted_user_id LIMIT 1)) AND (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=((SELECT brand_id FROM users WHERE id=NEW.owner_user_id LIMIT 1))),(SELECT brand_id FROM users WHERE id=NEW.owner_user_id LIMIT 1),NULL);
DROP TRIGGER IF EXISTS bu_trusted_users_brand_scope;
CREATE TRIGGER bu_trusted_users_brand_scope BEFORE UPDATE ON trusted_users FOR EACH ROW
SET NEW.brand_id=IF((NEW.brand_id=OLD.brand_id AND (SELECT brand_id FROM users WHERE id=NEW.owner_user_id LIMIT 1)=OLD.brand_id AND (SELECT brand_id FROM users WHERE id=NEW.trusted_user_id LIMIT 1)=OLD.brand_id) AND (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=OLD.brand_id),OLD.brand_id,NULL);

DROP TRIGGER IF EXISTS bi_user_story_hidden_brand_scope;
CREATE TRIGGER bi_user_story_hidden_brand_scope BEFORE INSERT ON user_story_hidden_contacts FOR EACH ROW
SET NEW.brand_id=IF(((SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1)=(SELECT brand_id FROM users WHERE id=NEW.hidden_user_id LIMIT 1)) AND (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=((SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1))),(SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1),NULL);
DROP TRIGGER IF EXISTS bu_user_story_hidden_brand_scope;
CREATE TRIGGER bu_user_story_hidden_brand_scope BEFORE UPDATE ON user_story_hidden_contacts FOR EACH ROW
SET NEW.brand_id=IF((NEW.brand_id=OLD.brand_id AND (SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1)=OLD.brand_id AND (SELECT brand_id FROM users WHERE id=NEW.hidden_user_id LIMIT 1)=OLD.brand_id) AND (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=OLD.brand_id),OLD.brand_id,NULL);

DROP TRIGGER IF EXISTS bi_public_chat_hidden_brand_scope;
CREATE TRIGGER bi_public_chat_hidden_brand_scope BEFORE INSERT ON public_chat_hidden_users FOR EACH ROW
SET NEW.brand_id=IF(((SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1)=(SELECT brand_id FROM users WHERE id=NEW.hidden_user_id LIMIT 1)) AND (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=((SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1))),(SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1),NULL);
DROP TRIGGER IF EXISTS bu_public_chat_hidden_brand_scope;
CREATE TRIGGER bu_public_chat_hidden_brand_scope BEFORE UPDATE ON public_chat_hidden_users FOR EACH ROW
SET NEW.brand_id=IF((NEW.brand_id=OLD.brand_id AND (SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1)=OLD.brand_id AND (SELECT brand_id FROM users WHERE id=NEW.hidden_user_id LIMIT 1)=OLD.brand_id) AND (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=OLD.brand_id),OLD.brand_id,NULL);
