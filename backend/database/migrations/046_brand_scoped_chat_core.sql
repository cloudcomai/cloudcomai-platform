-- Core chat data is partitioned by the owning brand. Existing rows belong to CloudComAI.
SET @users_brand_pk = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='users' AND index_name='uq_users_brand_id_id');
SET @users_brand_pk_sql = IF(@users_brand_pk=0,'ALTER TABLE users ADD UNIQUE KEY uq_users_brand_id_id (brand_id,id)','SELECT 1');
PREPARE brand_stmt FROM @users_brand_pk_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;

SET @chats_brand_column = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='chats' AND column_name='brand_id');
SET @chats_brand_sql = IF(@chats_brand_column=0,'ALTER TABLE chats ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 AFTER id','SELECT 1');
PREPARE brand_stmt FROM @chats_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @chats_brand_pk = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='chats' AND index_name='uq_chats_brand_id_id');
SET @chats_brand_pk_sql = IF(@chats_brand_pk=0,'ALTER TABLE chats ADD UNIQUE KEY uq_chats_brand_id_id (brand_id,id)','SELECT 1');
PREPARE brand_stmt FROM @chats_brand_pk_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @chats_brand_index = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='chats' AND index_name='idx_chats_brand_type');
SET @chats_brand_index_sql = IF(@chats_brand_index=0,'ALTER TABLE chats ADD INDEX idx_chats_brand_type (brand_id,type,id)','SELECT 1');
PREPARE brand_stmt FROM @chats_brand_index_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;

SET @members_brand_column = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='chat_members' AND column_name='brand_id');
SET @members_brand_sql = IF(@members_brand_column=0,'ALTER TABLE chat_members ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 AFTER chat_id','SELECT 1');
PREPARE brand_stmt FROM @members_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @members_brand_index = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='chat_members' AND index_name='idx_chat_members_brand_user');
SET @members_brand_index_sql = IF(@members_brand_index=0,'ALTER TABLE chat_members ADD INDEX idx_chat_members_brand_user (brand_id,user_id,status,chat_id)','SELECT 1');
PREPARE brand_stmt FROM @members_brand_index_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;

SET @messages_brand_column = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='messages' AND column_name='brand_id');
SET @messages_brand_sql = IF(@messages_brand_column=0,'ALTER TABLE messages ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 AFTER id','SELECT 1');
PREPARE brand_stmt FROM @messages_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @messages_brand_index = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='messages' AND index_name='idx_messages_brand_chat');
SET @messages_brand_index_sql = IF(@messages_brand_index=0,'ALTER TABLE messages ADD INDEX idx_messages_brand_chat (brand_id,chat_id,id)','SELECT 1');
PREPARE brand_stmt FROM @messages_brand_index_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;

-- Each request sets @cloudcomai_brand_id in db(). Triggers also validate that a
-- chat owner/member/sender belongs to the same brand as the chat.
DROP TRIGGER IF EXISTS bi_chats_brand_scope;
CREATE TRIGGER bi_chats_brand_scope BEFORE INSERT ON chats FOR EACH ROW
SET NEW.brand_id = CASE
    WHEN NEW.owner_id IS NULL THEN COALESCE(@cloudcomai_brand_id,1)
    WHEN (SELECT brand_id FROM users WHERE id=NEW.owner_id LIMIT 1) IS NULL THEN NULL
    WHEN @cloudcomai_brand_id IS NOT NULL AND (SELECT brand_id FROM users WHERE id=NEW.owner_id LIMIT 1) <> @cloudcomai_brand_id THEN NULL
    ELSE (SELECT brand_id FROM users WHERE id=NEW.owner_id LIMIT 1)
END;

DROP TRIGGER IF EXISTS bu_chats_brand_scope;
CREATE TRIGGER bu_chats_brand_scope BEFORE UPDATE ON chats FOR EACH ROW
SET NEW.brand_id = IF(
    (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=OLD.brand_id) AND
    NEW.brand_id=OLD.brand_id AND
    (NEW.owner_id IS NULL OR (SELECT brand_id FROM users WHERE id=NEW.owner_id LIMIT 1)=OLD.brand_id),
    OLD.brand_id,
    NULL
);

DROP TRIGGER IF EXISTS bi_chat_members_brand_scope;
CREATE TRIGGER bi_chat_members_brand_scope BEFORE INSERT ON chat_members FOR EACH ROW
SET NEW.brand_id = IF(
    (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=(SELECT brand_id FROM chats WHERE id=NEW.chat_id LIMIT 1)) AND
    (SELECT brand_id FROM chats WHERE id=NEW.chat_id LIMIT 1) =
    (SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1),
    (SELECT brand_id FROM chats WHERE id=NEW.chat_id LIMIT 1),
    NULL
);

DROP TRIGGER IF EXISTS bu_chat_members_brand_scope;
CREATE TRIGGER bu_chat_members_brand_scope BEFORE UPDATE ON chat_members FOR EACH ROW
SET NEW.brand_id = IF(
    (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=OLD.brand_id) AND
    NEW.brand_id=OLD.brand_id AND
    (SELECT brand_id FROM chats WHERE id=NEW.chat_id LIMIT 1)=OLD.brand_id AND
    (SELECT brand_id FROM users WHERE id=NEW.user_id LIMIT 1)=OLD.brand_id,
    OLD.brand_id,
    NULL
);

DROP TRIGGER IF EXISTS bi_messages_brand_scope;
CREATE TRIGGER bi_messages_brand_scope BEFORE INSERT ON messages FOR EACH ROW
SET NEW.brand_id = IF(
    (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=(SELECT brand_id FROM chats WHERE id=NEW.chat_id LIMIT 1)),
    IF(NEW.sender_id=0,
    (SELECT brand_id FROM chats WHERE id=NEW.chat_id LIMIT 1),
    IF(
        (SELECT brand_id FROM chats WHERE id=NEW.chat_id LIMIT 1) =
        (SELECT brand_id FROM users WHERE id=NEW.sender_id LIMIT 1),
        (SELECT brand_id FROM chats WHERE id=NEW.chat_id LIMIT 1),
        NULL
    )),
    NULL
);

DROP TRIGGER IF EXISTS bu_messages_brand_scope;
CREATE TRIGGER bu_messages_brand_scope BEFORE UPDATE ON messages FOR EACH ROW
SET NEW.brand_id = IF(
    (@cloudcomai_brand_id IS NULL OR @cloudcomai_brand_id=OLD.brand_id) AND
    NEW.brand_id=OLD.brand_id AND
    (SELECT brand_id FROM chats WHERE id=NEW.chat_id LIMIT 1)=OLD.brand_id AND
    (NEW.sender_id=0 OR (SELECT brand_id FROM users WHERE id=NEW.sender_id LIMIT 1)=OLD.brand_id),
    OLD.brand_id,
    NULL
);
