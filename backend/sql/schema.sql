CREATE DATABASE IF NOT EXISTS cloudcomai CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE i10982974_m6at1;

CREATE TABLE brands (id BIGINT UNSIGNED NOT NULL PRIMARY KEY,brand_key VARCHAR(40) NOT NULL,display_name VARCHAR(100) NOT NULL,enabled TINYINT(1) NOT NULL DEFAULT 0,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY uq_brands_key (brand_key)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO brands (id,brand_key,display_name,enabled) VALUES (1,'cloudcomai','CloudComAI',1),(2,'texttora','TextTora',0);
CREATE TABLE users (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,user_id VARCHAR(30) NULL,name VARCHAR(120) NOT NULL,email VARCHAR(190) NULL,mobile VARCHAR(30) NULL,password_hash VARCHAR(255) NOT NULL,dob DATE NOT NULL,gender ENUM('Male','Female') NOT NULL,email_verified TINYINT(1) NOT NULL DEFAULT 0,mobile_verified TINYINT(1) NOT NULL DEFAULT 0,account_status ENUM('active','suspended','deleted') NOT NULL DEFAULT 'active',created_at DATETIME NOT NULL,updated_at DATETIME NULL,UNIQUE KEY uq_users_brand_user_id (brand_id,user_id),UNIQUE KEY uq_users_brand_email (brand_id,email),UNIQUE KEY uq_users_brand_mobile (brand_id,mobile),UNIQUE KEY uq_users_brand_id_id (brand_id,id),KEY idx_users_brand_id (brand_id),CONSTRAINT fk_users_brand FOREIGN KEY (brand_id) REFERENCES brands(id)) ENGINE=InnoDB;
CREATE TABLE user_chat_preferences (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,font_color VARCHAR(20) NOT NULL DEFAULT 'default',updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,INDEX idx_user_chat_preferences_font_color(font_color),
    INDEX idx_bscope_user_chat_preferences (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE chats (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,type ENUM('private','group','public','community') NOT NULL,name VARCHAR(160) NULL,group_category VARCHAR(80) NULL,room_type ENUM('city','language') NOT NULL DEFAULT 'city',language_code VARCHAR(16) NULL,owner_id BIGINT UNSIGNED NULL,retention_seconds INT UNSIGNED NULL,created_at DATETIME NOT NULL,updated_at DATETIME NULL,UNIQUE KEY uq_chats_brand_id_id (brand_id,id),INDEX idx_chats_brand_type (brand_id,type,id),INDEX(owner_id),INDEX(group_category),INDEX(room_type,language_code)) ENGINE=InnoDB;
CREATE TABLE chat_members (chat_id BIGINT UNSIGNED NOT NULL,brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,user_id BIGINT UNSIGNED NOT NULL,role ENUM('owner','admin','moderator','member','readonly') NOT NULL DEFAULT 'member',status ENUM('active','pending','removed','banned') NOT NULL DEFAULT 'active',joined_at DATETIME NOT NULL,PRIMARY KEY(chat_id,user_id),INDEX idx_chat_members_brand_user (brand_id,user_id,status,chat_id),INDEX(user_id,status)) ENGINE=InnoDB;
CREATE TABLE messages (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,chat_id BIGINT UNSIGNED NOT NULL,sender_id BIGINT UNSIGNED NOT NULL,type VARCHAR(40) NOT NULL DEFAULT 'text',body TEXT NULL,reply_to_message_id BIGINT UNSIGNED NULL,edit_count TINYINT UNSIGNED NOT NULL DEFAULT 0,edited_at DATETIME NULL,deleted_for_everyone TINYINT(1) NOT NULL DEFAULT 0,expires_at DATETIME NULL,created_at DATETIME NOT NULL,INDEX idx_messages_brand_chat (brand_id,chat_id,id),INDEX(chat_id,id),INDEX(sender_id),INDEX(expires_at),INDEX(reply_to_message_id)) ENGINE=InnoDB;
CREATE TABLE message_user_states (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,message_id BIGINT UNSIGNED NOT NULL,user_id BIGINT UNSIGNED NOT NULL,hidden TINYINT(1) NOT NULL DEFAULT 0,PRIMARY KEY(message_id,user_id));
-- CloudComAI @Mentions foundation for eligible group/public-chat recipients.
-- Migration 026 is used by the open group attachment-access PR, so this feature
-- deliberately uses 027 to avoid colliding with that unmerged branch.
CREATE TABLE IF NOT EXISTS message_mentions (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    message_id BIGINT UNSIGNED NOT NULL,
    chat_id BIGINT UNSIGNED NOT NULL,
    sender_id BIGINT UNSIGNED NOT NULL,
    recipient_id BIGINT UNSIGNED NOT NULL,
    chat_type ENUM('group','public') NOT NULL,
    notification_id BIGINT UNSIGNED NULL,
    read_at DATETIME NULL,
    removed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_message_mentions_recipient_active (recipient_id, removed_at, id),
    INDEX idx_message_mentions_recipient_unread (recipient_id, removed_at, read_at, id),
    INDEX idx_message_mentions_message_active (message_id, removed_at, recipient_id),
    INDEX idx_message_mentions_chat_message (chat_id, message_id),
    INDEX idx_bscope_message_user_states (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE message_read_receipts (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,message_id BIGINT UNSIGNED NOT NULL,user_id BIGINT UNSIGNED NOT NULL,read_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(message_id,user_id),INDEX idx_message_read_receipts_user_message(user_id,message_id),INDEX idx_message_read_receipts_message_read_at(message_id,read_at),
    INDEX idx_bscope_message_read_receipts (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE group_invites (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,chat_id BIGINT UNSIGNED NOT NULL,token_hash CHAR(64) NOT NULL UNIQUE,created_by BIGINT UNSIGNED NOT NULL,requires_approval TINYINT(1) NOT NULL DEFAULT 0,max_uses INT UNSIGNED NULL,use_count INT UNSIGNED NOT NULL DEFAULT 0,expires_at DATETIME NULL,active TINYINT(1) NOT NULL DEFAULT 1,created_at DATETIME NOT NULL,INDEX(chat_id),INDEX(active,expires_at),
    INDEX idx_bscope_group_invites (brand_id)
) ENGINE=InnoDB;
CREATE TABLE group_shortcuts (user_id BIGINT UNSIGNED NOT NULL,chat_id BIGINT UNSIGNED NOT NULL,display_order INT NOT NULL DEFAULT 0,created_at DATETIME NOT NULL,PRIMARY KEY(user_id,chat_id));
CREATE TABLE user_interests (user_id BIGINT UNSIGNED NOT NULL,interest VARCHAR(100) NOT NULL,display_order INT NOT NULL DEFAULT 0,pinned TINYINT(1) NOT NULL DEFAULT 1,hidden TINYINT(1) NOT NULL DEFAULT 0,updated_at DATETIME NOT NULL,PRIMARY KEY(user_id,interest));
CREATE TABLE polls (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,chat_id BIGINT UNSIGNED NOT NULL,creator_id BIGINT UNSIGNED NOT NULL,question VARCHAR(500) NOT NULL,multiple_choice TINYINT(1) NOT NULL DEFAULT 0,anonymous TINYINT(1) NOT NULL DEFAULT 0,created_at DATETIME NOT NULL,closes_at DATETIME NULL,closed_at DATETIME NULL,INDEX(chat_id));
CREATE TABLE poll_options (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,poll_id BIGINT UNSIGNED NOT NULL,option_text VARCHAR(300) NOT NULL,display_order INT NOT NULL,INDEX(poll_id));
CREATE TABLE poll_votes (poll_id BIGINT UNSIGNED NOT NULL,option_id BIGINT UNSIGNED NOT NULL,user_id BIGINT UNSIGNED NOT NULL,created_at DATETIME NOT NULL,PRIMARY KEY(poll_id,option_id,user_id));
CREATE TABLE stories (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,user_id BIGINT UNSIGNED NOT NULL,type VARCHAR(30) NOT NULL,content LONGTEXT NOT NULL,audience VARCHAR(40) NOT NULL DEFAULT 'friends',created_at DATETIME NOT NULL,expires_at DATETIME NOT NULL,deleted_at DATETIME NULL,INDEX idx_stories_brand_owner_expiry(brand_id,user_id,expires_at,id),INDEX(user_id),INDEX(expires_at),INDEX idx_stories_user_expiry(user_id,expires_at,id)) ENGINE=InnoDB;
CREATE TABLE story_views (brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,story_id BIGINT UNSIGNED NOT NULL,viewer_id BIGINT UNSIGNED NOT NULL,viewed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(story_id,viewer_id),INDEX idx_story_views_brand_viewer(brand_id,viewer_id,story_id),INDEX idx_story_views_viewer_story(viewer_id,story_id),INDEX idx_story_views_story_viewed_at(story_id,viewed_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE live_locations (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,chat_id BIGINT UNSIGNED NOT NULL,user_id BIGINT UNSIGNED NOT NULL,latitude DECIMAL(10,7) NOT NULL,longitude DECIMAL(10,7) NOT NULL,started_at DATETIME NOT NULL,last_update_at DATETIME NOT NULL,expires_at DATETIME NOT NULL,stopped_at DATETIME NULL,active TINYINT(1) NOT NULL DEFAULT 1,INDEX(chat_id,active),INDEX(expires_at),
    INDEX idx_bscope_live_locations (brand_id)
) ENGINE=InnoDB;
CREATE TABLE calls (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,caller_id BIGINT UNSIGNED NOT NULL,recipient_id BIGINT UNSIGNED NOT NULL,type ENUM('audio','video') NOT NULL,status VARCHAR(30) NOT NULL,session_token_hash CHAR(64) NOT NULL,created_at DATETIME NOT NULL,updated_at DATETIME NULL,expires_at DATETIME NOT NULL,INDEX(caller_id),INDEX(recipient_id),INDEX(status),
    INDEX idx_bscope_calls (brand_id)
) ENGINE=InnoDB;
CREATE TABLE password_reset_tokens (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,token_hash CHAR(64) NOT NULL UNIQUE,expires_at DATETIME NOT NULL,created_at DATETIME NOT NULL,used_at DATETIME NULL,INDEX(user_id),INDEX(expires_at),INDEX(user_id,used_at)) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS group_attachment_access (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    chat_id BIGINT UNSIGNED NOT NULL,
    grant_scope ENUM('member','group') NOT NULL,
    member_id BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '0 means group-wide grant',
    download_enabled TINYINT(1) NOT NULL DEFAULT 0,
    forward_enabled TINYINT(1) NOT NULL DEFAULT 0,
    expires_at DATETIME NULL,
    revoked_at DATETIME NULL,
    created_by BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_group_attachment_access_scope_member (chat_id,grant_scope,member_id),
    INDEX idx_group_attachment_access_expiry (chat_id,expires_at,revoked_at),
    INDEX idx_bscope_group_attachment_access (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE message_attachments (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,message_id BIGINT UNSIGNED NOT NULL,original_filename VARCHAR(255) NOT NULL,stored_filename VARCHAR(255) NOT NULL UNIQUE,storage_path VARCHAR(500) NOT NULL,thumbnail_filename VARCHAR(255) NULL,thumbnail_path VARCHAR(500) NULL,mime_type VARCHAR(150) NOT NULL,file_size BIGINT UNSIGNED NOT NULL,width INT UNSIGNED NULL,height INT UNSIGNED NULL,duration_seconds DECIMAL(10,3) NULL,download_policy ENUM('ALLOW','APPROVAL_REQUIRED','VIEW_ONLY') NOT NULL DEFAULT 'APPROVAL_REQUIRED',created_at DATETIME NOT NULL,INDEX(message_id),INDEX(download_policy),
    INDEX idx_bscope_message_attachments (brand_id)
) ENGINE=InnoDB;
CREATE TABLE attachment_download_requests (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,attachment_id BIGINT UNSIGNED NOT NULL,requester_id BIGINT UNSIGNED NOT NULL,sender_id BIGINT UNSIGNED NOT NULL,request_type ENUM('DOWNLOAD','FORWARD') NOT NULL DEFAULT 'DOWNLOAD',status ENUM('PENDING','APPROVED','DENIED') NOT NULL DEFAULT 'PENDING',requested_at DATETIME NOT NULL,responded_at DATETIME NULL,UNIQUE KEY uq_attachment_request_action(attachment_id,requester_id,request_type),INDEX(sender_id,status),INDEX(requester_id,request_type,status),INDEX(attachment_id,status),
    INDEX idx_bscope_attachment_download_requests (brand_id)
) ENGINE=InnoDB;
CREATE TABLE phone_contacts (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,contact_key VARCHAR(320) NOT NULL,display_name VARCHAR(255) NULL,email VARCHAR(320) NULL,phone VARCHAR(100) NULL,created_at DATETIME NOT NULL,updated_at DATETIME NOT NULL,UNIQUE KEY uq_phone_contacts_user_key(user_id,contact_key),INDEX(user_id),INDEX(user_id,email),INDEX(user_id,phone));
CREATE TABLE IF NOT EXISTS account_backup_settings (user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,backup_account_email VARCHAR(190) NOT NULL,automatic_frequency ENUM('off','daily','weekly','monthly') NOT NULL DEFAULT 'off',include_videos TINYINT(1) NOT NULL DEFAULT 0,wifi_only TINYINT(1) NOT NULL DEFAULT 1,updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,INDEX idx_account_backup_settings_email (backup_account_email),
    INDEX idx_bscope_phone_contacts (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS account_backups (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,version INT UNSIGNED NOT NULL,file_path VARCHAR(500) NOT NULL,backup_size BIGINT UNSIGNED NOT NULL DEFAULT 0,last_backup_at DATETIME NOT NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,INDEX idx_account_backups_last_backup (last_backup_at),
    INDEX idx_bscope_account_backups (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS account_backup_versions (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,version INT UNSIGNED NOT NULL,file_path VARCHAR(500) NOT NULL,backup_size BIGINT UNSIGNED NOT NULL DEFAULT 0,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY uq_account_backup_version (user_id,version),INDEX idx_account_backup_versions_user_created (user_id,created_at),
    INDEX idx_bscope_account_backup_versions (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS notification_delivery_queue (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,notification_id BIGINT UNSIGNED NOT NULL,device_id BIGINT UNSIGNED NOT NULL,status ENUM('PENDING','SENT','FAILED') NOT NULL DEFAULT 'PENDING',attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,ticket_id VARCHAR(128) NULL,last_error VARCHAR(500) NULL,available_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,UNIQUE KEY uq_notification_delivery (notification_id,device_id),INDEX idx_notification_delivery_brand_pending (brand_id,status,available_at,id),INDEX idx_notification_delivery_pending (status,available_at,id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Language public rooms. The stable language_code is used for search and room identity.
INSERT INTO chats(type,name,group_category,room_type,language_code,owner_id,retention_seconds,created_at)
SELECT 'public',v.name,'language','language',v.code,NULL,14400,UTC_TIMESTAMP()
FROM (
    SELECT 'French' AS name,'fr' AS code
    UNION ALL SELECT 'Spanish','es'
    UNION ALL SELECT 'Arabic','ar'
    UNION ALL SELECT 'Assamese','as'
    UNION ALL SELECT 'Bengali','bn'
    UNION ALL SELECT 'Gujarati','gu'
    UNION ALL SELECT 'Hindi','hi'
    UNION ALL SELECT 'Kannada','kn'
    UNION ALL SELECT 'Kashmiri','ks'
    UNION ALL SELECT 'Konkani','kok'
    UNION ALL SELECT 'Malayalam','ml'
    UNION ALL SELECT 'Manipuri (Meitei)','mni'
    UNION ALL SELECT 'Marathi','mr'
    UNION ALL SELECT 'Nepali','ne'
    UNION ALL SELECT 'Odia','or'
    UNION ALL SELECT 'Punjabi','pa'
    UNION ALL SELECT 'Sanskrit','sa'
    UNION ALL SELECT 'Sindhi','sd'
    UNION ALL SELECT 'Tamil','ta'
    UNION ALL SELECT 'Telugu','te'
    UNION ALL SELECT 'Urdu','ur'
) v
WHERE NOT EXISTS (
    SELECT 1 FROM chats c WHERE c.type='public' AND c.room_type='language' AND c.language_code=v.code
);
