-- CloudComAI Platform - consolidated fresh-install schema
-- Generated for a brand-new website launch.
--
-- IMPORTANT:
-- 1. In phpMyAdmin, select the new empty database before importing this file.
-- 2. Do not import this file into an existing CloudComAI database.
-- 3. This file intentionally does not CREATE or USE a named database so it works
--    with the database name assigned by the hosting provider.

SET NAMES utf8mb4;
SET time_zone = '+00:00';
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS brands (
    id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    brand_key VARCHAR(40) NOT NULL,
    display_name VARCHAR(100) NOT NULL,
    enabled TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_brands_key (brand_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO brands (id, brand_key, display_name, enabled)
VALUES (1, 'cloudcomai', 'CloudComAI', 1), (2, 'texttora', 'TextTora', 1)
ON DUPLICATE KEY UPDATE brand_key=VALUES(brand_key), display_name=VALUES(display_name);

CREATE TABLE IF NOT EXISTS users (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id VARCHAR(30) NULL,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(190) NULL,
    mobile VARCHAR(30) NULL,
    password_hash VARCHAR(255) NOT NULL,
    dob DATE NOT NULL,
    gender ENUM('Male','Female') NOT NULL,
    email_verified TINYINT(1) NOT NULL DEFAULT 0,
    mobile_verified TINYINT(1) NOT NULL DEFAULT 0,
    account_status ENUM('active','suspended','deleted') NOT NULL DEFAULT 'active',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL,
    UNIQUE KEY uq_users_brand_user_id (brand_id, user_id),
    UNIQUE KEY uq_users_brand_id_id (brand_id, id),
    UNIQUE KEY uq_users_brand_email (brand_id, email),
    UNIQUE KEY uq_users_brand_mobile (brand_id, mobile),
    INDEX idx_users_brand_id (brand_id),
    CONSTRAINT fk_users_brand FOREIGN KEY (brand_id) REFERENCES brands(id),
    INDEX idx_users_account_status (account_status),
    INDEX idx_users_updated_at (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS otp_challenges (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    challenge_hash CHAR(64) NOT NULL,
    user_id BIGINT UNSIGNED NULL,
    purpose ENUM('registration','first_login','mobile_change') NOT NULL,
    destination_email VARCHAR(190) NULL,
    destination_mobile VARCHAR(30) NULL,
    otp_hash CHAR(64) NOT NULL,
    attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
    expires_at DATETIME NOT NULL,
    consumed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_otp_challenges_brand_user_purpose (brand_id, user_id, purpose, created_at),
    INDEX idx_otp_challenges_user_purpose (user_id, purpose, created_at),
    INDEX idx_otp_challenges_expiry (expires_at),
    UNIQUE KEY uq_otp_challenges_hash (challenge_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_mfa_state (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    first_login_verified_at DATETIME NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_bscope_user_mfa_state (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Persistent trusted-device records for MFA login.
-- A device stays trusted across app/browser restarts and is untrusted on explicit logout.
CREATE TABLE IF NOT EXISTS trusted_login_devices (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64) NOT NULL,
    device_label VARCHAR(160) NOT NULL DEFAULT 'Remembered device',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_used_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    revoked_at DATETIME NULL,
    UNIQUE KEY uq_trusted_login_devices_brand_token (brand_id, token_hash),
    INDEX idx_trusted_login_devices_brand_user (brand_id, user_id, revoked_at, last_used_at),
    INDEX idx_trusted_login_devices_user (user_id, revoked_at, last_used_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_chat_preferences (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    font_color VARCHAR(20) NOT NULL DEFAULT 'default',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_user_chat_preferences_font_color (font_color),
    INDEX idx_bscope_user_chat_preferences (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_session_versions (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    session_version BIGINT UNSIGNED NOT NULL DEFAULT 0,
    INDEX idx_bscope_user_session_versions (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chats (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    type ENUM('private','group','public','community') NOT NULL,
    name VARCHAR(160) NULL,
    group_category VARCHAR(80) NULL,
    group_description VARCHAR(256) NOT NULL DEFAULT '',
    room_type ENUM('city','language') NOT NULL DEFAULT 'city',
    language_code VARCHAR(16) NULL,
    owner_id BIGINT UNSIGNED NULL,
    retention_seconds INT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL,
    UNIQUE KEY uq_chats_brand_id_id (brand_id,id),
    INDEX idx_chats_brand_type (brand_id,type,id),
    INDEX idx_chats_owner_id (owner_id),
    INDEX idx_chats_group_category (group_category),
    INDEX idx_chats_room_type_language (room_type, language_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Fixed public city/town rooms. Public room messages expire after 4 hours by default.
INSERT INTO chats(type,name,group_category,owner_id,retention_seconds,created_at)
SELECT 'public',v.name,'india-city',NULL,14400,UTC_TIMESTAMP()
FROM (
    SELECT 'Ahmedabad' AS name
    UNION ALL SELECT 'Agra'
    UNION ALL SELECT 'Amritsar'
    UNION ALL SELECT 'Bengaluru'
    UNION ALL SELECT 'Bareilly'
    UNION ALL SELECT 'Bhopal'
    UNION ALL SELECT 'Bhubaneswar'
    UNION ALL SELECT 'Chandigarh'
    UNION ALL SELECT 'Chennai'
    UNION ALL SELECT 'Coimbatore'
    UNION ALL SELECT 'Dehradun'
    UNION ALL SELECT 'Delhi'
    UNION ALL SELECT 'Faridabad'
    UNION ALL SELECT 'Ghaziabad'
    UNION ALL SELECT 'Guwahati'
    UNION ALL SELECT 'Gwalior'
    UNION ALL SELECT 'Hubballi'
    UNION ALL SELECT 'Hyderabad'
    UNION ALL SELECT 'Indore'
    UNION ALL SELECT 'Jaipur'
    UNION ALL SELECT 'Jabalpur'
    UNION ALL SELECT 'Jodhpur'
    UNION ALL SELECT 'Kanpur'
    UNION ALL SELECT 'Kochi'
    UNION ALL SELECT 'Kolkata'
    UNION ALL SELECT 'Kota'
    UNION ALL SELECT 'Lucknow'
    UNION ALL SELECT 'Ludhiana'
    UNION ALL SELECT 'Madurai'
    UNION ALL SELECT 'Meerut'
    UNION ALL SELECT 'Mumbai'
    UNION ALL SELECT 'Mysuru'
    UNION ALL SELECT 'Nagpur'
    UNION ALL SELECT 'Nashik'
    UNION ALL SELECT 'Patna'
    UNION ALL SELECT 'Pune'
    UNION ALL SELECT 'Raipur'
    UNION ALL SELECT 'Rajkot'
    UNION ALL SELECT 'Ranchi'
    UNION ALL SELECT 'Salem'
    UNION ALL SELECT 'Srinagar'
    UNION ALL SELECT 'Surat'
    UNION ALL SELECT 'Thiruvananthapuram'
    UNION ALL SELECT 'Tiruchirappalli'
    UNION ALL SELECT 'Tiruppur'
    UNION ALL SELECT 'Vadodara'
    UNION ALL SELECT 'Varanasi'
    UNION ALL SELECT 'Vijayawada'
    UNION ALL SELECT 'Visakhapatnam'
    UNION ALL SELECT 'Warangal'
) v
WHERE NOT EXISTS (
    SELECT 1 FROM chats c
    WHERE c.type='public' AND c.group_category='india-city' AND c.name=v.name
);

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

CREATE TABLE IF NOT EXISTS chat_members (
    chat_id BIGINT UNSIGNED NOT NULL,
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL,
    role ENUM('owner','admin','moderator','member','readonly') NOT NULL DEFAULT 'member',
    status ENUM('active','pending','removed','banned') NOT NULL DEFAULT 'active',
    joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (chat_id, user_id),
    INDEX idx_chat_members_brand_user (brand_id,user_id,status,chat_id),
    INDEX idx_chat_members_user_status (user_id, status),
    INDEX idx_chat_members_user_status_chat (user_id, status, chat_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS messages (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    chat_id BIGINT UNSIGNED NOT NULL,
    sender_id BIGINT UNSIGNED NOT NULL,
    type VARCHAR(40) NOT NULL DEFAULT 'text',
    body TEXT NULL,
    reply_to_message_id BIGINT UNSIGNED NULL,
    edit_count TINYINT UNSIGNED NOT NULL DEFAULT 0,
    edited_at DATETIME NULL,
    deleted_for_everyone TINYINT(1) NOT NULL DEFAULT 0,
    expires_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_messages_brand_chat (brand_id,chat_id,id),
    INDEX idx_messages_chat_id_id (chat_id, id),
    INDEX idx_messages_chat_created_id (chat_id, created_at, id),
    INDEX idx_messages_sender_id (sender_id),
    INDEX idx_messages_expires_at (expires_at),
    INDEX idx_messages_reply_to (reply_to_message_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_devices (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL,
    platform ENUM('ANDROID','IOS') NOT NULL,
    token VARCHAR(512) NOT NULL,
    revoked_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_notification_device_brand_token (brand_id, token),
    INDEX idx_notification_devices_brand_user (brand_id, user_id, revoked_at),
    INDEX idx_notification_devices_user (user_id, revoked_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_history (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL,
    category ENUM('message','group','attachment','system') NOT NULL,
    title VARCHAR(160) NOT NULL,
    body VARCHAR(500) NOT NULL,
    data_json JSON NULL,
    read_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_notification_history_brand_cursor (brand_id, user_id, id),
    INDEX idx_notification_history_brand_unread (brand_id, user_id, read_at, id),
    INDEX idx_notification_history_user_cursor (user_id, id),
    INDEX idx_notification_history_user_unread (user_id, read_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notification_delivery_queue (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    notification_id BIGINT UNSIGNED NOT NULL,
    device_id BIGINT UNSIGNED NOT NULL,
    status ENUM('PENDING','SENT','FAILED') NOT NULL DEFAULT 'PENDING',
    attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
    ticket_id VARCHAR(128) NULL,
    last_error VARCHAR(500) NULL,
    available_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_notification_delivery (notification_id, device_id),
    INDEX idx_notification_delivery_brand_pending (brand_id, status, available_at, id),
    INDEX idx_notification_delivery_pending (status, available_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS message_user_states (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    message_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    hidden TINYINT(1) NOT NULL DEFAULT 0,
    PRIMARY KEY (message_id, user_id),
    INDEX idx_bscope_message_user_states (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS chat_user_states (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    chat_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    hidden TINYINT(1) NOT NULL DEFAULT 0,
    cleared_through_message_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
    last_read_message_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
    notifications_muted TINYINT(1) NOT NULL DEFAULT 0,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (chat_id, user_id),
    INDEX idx_chat_user_states_user_hidden (user_id, hidden),
    INDEX idx_chat_user_states_user_muted (user_id, notifications_muted),
    INDEX idx_bscope_chat_user_states (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_privacy_settings (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    hide_online_status TINYINT(1) NOT NULL DEFAULT 0,
    media_auto_download TINYINT(1) NOT NULL DEFAULT 0,
    screenshot_alerts TINYINT(1) NOT NULL DEFAULT 1,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_bscope_user_privacy_settings (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_blocks (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL, 
    blocked_user_id BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, blocked_user_id),
    INDEX idx_user_blocks_brand_pair (brand_id,user_id,blocked_user_id),
    INDEX idx_user_blocks_blocked_user (blocked_user_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS friend_requests (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    requester_id BIGINT UNSIGNED NOT NULL,
    recipient_id BIGINT UNSIGNED NOT NULL,
    status ENUM('pending','accepted','declined','blocked','cancelled') NOT NULL DEFAULT 'pending',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    responded_at DATETIME NULL,
    INDEX idx_friend_requests_brand_requester (brand_id,requester_id,status,id),
    INDEX idx_friend_requests_brand_recipient (brand_id,recipient_id,status,id),
    INDEX idx_friend_requests_recipient_status (recipient_id, status, id),
    INDEX idx_friend_requests_requester_status (requester_id, status, id),
    INDEX idx_friend_requests_pair (requester_id, recipient_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS group_invites (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    chat_id BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64) NOT NULL,
    created_by BIGINT UNSIGNED NOT NULL,
    requires_approval TINYINT(1) NOT NULL DEFAULT 0,
    max_uses INT UNSIGNED NULL,
    use_count INT UNSIGNED NOT NULL DEFAULT 0,
    expires_at DATETIME NULL,
    active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_group_invites_token_hash (token_hash),
    INDEX idx_group_invites_chat_id (chat_id),
    INDEX idx_group_invites_active_expiry (active, expires_at),
    INDEX idx_bscope_group_invites (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS group_shortcuts (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL,
    chat_id BIGINT UNSIGNED NOT NULL,
    display_order INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, chat_id),
    INDEX idx_bscope_group_shortcuts (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_interests (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL,
    interest VARCHAR(100) NOT NULL,
    display_order INT NOT NULL DEFAULT 0,
    pinned TINYINT(1) NOT NULL DEFAULT 1,
    hidden TINYINT(1) NOT NULL DEFAULT 0,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, interest),
    INDEX idx_bscope_user_interests (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS polls (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    chat_id BIGINT UNSIGNED NOT NULL,
    creator_id BIGINT UNSIGNED NOT NULL,
    question VARCHAR(500) NOT NULL,
    multiple_choice TINYINT(1) NOT NULL DEFAULT 0,
    anonymous TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    closes_at DATETIME NULL,
    closed_at DATETIME NULL,
    INDEX idx_polls_chat_id (chat_id),
    INDEX idx_bscope_polls (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS poll_options (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    poll_id BIGINT UNSIGNED NOT NULL,
    option_text VARCHAR(300) NOT NULL,
    display_order INT NOT NULL,
    INDEX idx_poll_options_poll_id (poll_id),
    INDEX idx_bscope_poll_options (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS poll_votes (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    poll_id BIGINT UNSIGNED NOT NULL,
    option_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (poll_id, option_id, user_id),
    INDEX idx_poll_votes_user (poll_id, user_id),
    INDEX idx_bscope_poll_votes (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS stories (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL,
    type VARCHAR(30) NOT NULL,
    content TEXT NOT NULL,
    audience VARCHAR(40) NOT NULL DEFAULT 'friends',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME NOT NULL,
    deleted_at DATETIME NULL,
    INDEX idx_stories_brand_owner_expiry (brand_id,user_id,expires_at,id),
    INDEX idx_stories_user_id (user_id),
    INDEX idx_stories_expires_at (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS story_views (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    story_id BIGINT UNSIGNED NOT NULL,
    viewer_id BIGINT UNSIGNED NOT NULL,
    viewed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (story_id, viewer_id),
    INDEX idx_story_views_brand_viewer (brand_id,viewer_id,story_id),
    INDEX idx_story_views_viewer_story (viewer_id, story_id),
    INDEX idx_story_views_story_viewed_at (story_id, viewed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS story_groups (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    story_id BIGINT UNSIGNED NOT NULL,
    chat_id BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (story_id, chat_id),
    INDEX idx_story_groups_brand_chat (brand_id,chat_id,story_id),
    INDEX idx_story_groups_chat_story (chat_id, story_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_story_hidden_contacts (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL,
    hidden_user_id BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, hidden_user_id),
    INDEX idx_story_hidden_brand_pair (brand_id,user_id,hidden_user_id),
    INDEX idx_story_hidden_contact (hidden_user_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS live_locations (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    chat_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    latitude DECIMAL(10,7) NOT NULL,
    longitude DECIMAL(10,7) NOT NULL,
    started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_update_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME NOT NULL,
    stopped_at DATETIME NULL,
    active TINYINT(1) NOT NULL DEFAULT 1,
    INDEX idx_live_locations_chat_active (chat_id, active),
    INDEX idx_live_locations_expires_at (expires_at),
    INDEX idx_bscope_live_locations (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS calls (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    caller_id BIGINT UNSIGNED NOT NULL,
    recipient_id BIGINT UNSIGNED NOT NULL,
    type ENUM('audio','video') NOT NULL,
    status VARCHAR(30) NOT NULL,
    session_token_hash CHAR(64) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NULL,
    expires_at DATETIME NOT NULL,
    INDEX idx_calls_caller_id (caller_id),
    INDEX idx_calls_recipient_id (recipient_id),
    INDEX idx_calls_status (status),
    INDEX idx_bscope_calls (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    used_at DATETIME NULL,
    UNIQUE KEY uq_password_reset_token_hash (token_hash),
    INDEX idx_password_reset_user_id (user_id),
    INDEX idx_password_reset_expires_at (expires_at),
    INDEX idx_password_reset_brand_user (brand_id, user_id, used_at),
    INDEX idx_password_reset_user_used (user_id, used_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

CREATE TABLE IF NOT EXISTS message_attachments (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    message_id BIGINT UNSIGNED NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    stored_filename VARCHAR(255) NOT NULL,
    storage_path VARCHAR(500) NOT NULL,
    thumbnail_filename VARCHAR(255) NULL,
    thumbnail_path VARCHAR(500) NULL,
    mime_type VARCHAR(150) NOT NULL,
    file_size BIGINT UNSIGNED NOT NULL,
    width INT UNSIGNED NULL,
    height INT UNSIGNED NULL,
    duration_seconds DECIMAL(10,3) NULL,
    download_policy ENUM('ALLOW','APPROVAL_REQUIRED','VIEW_ONLY') NOT NULL DEFAULT 'APPROVAL_REQUIRED',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_message_attachments_stored_filename (stored_filename),
    INDEX idx_message_attachments_message_id (message_id),
    INDEX idx_message_attachments_download_policy (download_policy),
    INDEX idx_bscope_message_attachments (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attachment_download_requests (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    attachment_id BIGINT UNSIGNED NOT NULL,
    requester_id BIGINT UNSIGNED NOT NULL,
    sender_id BIGINT UNSIGNED NOT NULL,
    status ENUM('PENDING','APPROVED','DENIED') NOT NULL DEFAULT 'PENDING',
    requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    responded_at DATETIME NULL,
    UNIQUE KEY uq_attachment_request (attachment_id, requester_id),
    INDEX idx_attachment_requests_sender_status (sender_id, status),
    INDEX idx_attachment_requests_requester_status (requester_id, status),
    INDEX idx_attachment_requests_attachment_status (attachment_id, status),
    INDEX idx_bscope_attachment_download_requests (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS google_oauth_states (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    state VARCHAR(128) NOT NULL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_google_oauth_states_expiry (expires_at),
    INDEX idx_google_oauth_states_user (user_id),
    INDEX idx_bscope_google_oauth_states (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS google_accounts (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    google_subject VARCHAR(255) NULL,
    google_email VARCHAR(320) NULL,
    refresh_token_encrypted TEXT NOT NULL,
    scope TEXT NULL,
    contacts_sync_token TEXT NULL,
    last_contacts_sync_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_google_accounts_user (user_id),
    UNIQUE KEY uq_google_accounts_subject (google_subject),
    INDEX idx_google_accounts_email (google_email),
    INDEX idx_bscope_google_accounts (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS google_contacts (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    google_account_id BIGINT UNSIGNED NOT NULL,
    resource_name VARCHAR(255) NOT NULL,
    display_name VARCHAR(255) NULL,
    given_name VARCHAR(255) NULL,
    family_name VARCHAR(255) NULL,
    email VARCHAR(320) NULL,
    phone VARCHAR(100) NULL,
    photo_url TEXT NULL,
    google_etag VARCHAR(255) NULL,
    deleted_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_google_contacts_resource (google_account_id, resource_name),
    INDEX idx_google_contacts_user (user_id),
    INDEX idx_google_contacts_email (user_id, email),
    CONSTRAINT fk_google_contacts_account
        FOREIGN KEY (google_account_id) REFERENCES google_accounts (id)
        ON DELETE CASCADE,
    INDEX idx_bscope_google_contacts (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS schema_migrations (
    version VARCHAR(255) NOT NULL PRIMARY KEY,
    executed_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS message_deletions (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    message_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    chat_id BIGINT UNSIGNED NOT NULL,
    deleted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_message_deletions_chat (chat_id, message_id),
    INDEX idx_bscope_message_deletions (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS file_cleanup_queue (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    storage_path VARCHAR(512) NOT NULL PRIMARY KEY,
    attempts INT UNSIGNED NOT NULL DEFAULT 0,
    last_error VARCHAR(255) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_bscope_file_cleanup_queue (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_notification_preferences (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL,
    enabled TINYINT(1) NOT NULL DEFAULT 1,
    message TINYINT(1) NOT NULL DEFAULT 1,
    `group` TINYINT(1) NOT NULL DEFAULT 1,
    attachment TINYINT(1) NOT NULL DEFAULT 1,
    `system` TINYINT(1) NOT NULL DEFAULT 1,
    PRIMARY KEY (brand_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS profile_visibility (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    share_email TINYINT(1) NOT NULL DEFAULT 0,
    share_mobile TINYINT(1) NOT NULL DEFAULT 0,
    share_age TINYINT(1) NOT NULL DEFAULT 1,
    share_gender TINYINT(1) NOT NULL DEFAULT 1,
    INDEX idx_bscope_profile_visibility (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS saved_messages (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    message_id BIGINT UNSIGNED NOT NULL,
    saved_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_saved_message (user_id, message_id),
    INDEX idx_saved_messages_cursor (user_id, id),
    INDEX idx_bscope_saved_messages (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS group_role_events (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    chat_id BIGINT UNSIGNED NOT NULL,
    actor_id BIGINT UNSIGNED NOT NULL,
    previous_owner_id BIGINT UNSIGNED NOT NULL,
    new_owner_id BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_group_role_events_chat (chat_id, id),
    INDEX idx_bscope_group_role_events (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS message_send_requests (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL,
    client_id VARCHAR(96) NOT NULL,
    request_hash CHAR(64) NOT NULL,
    message_id BIGINT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, client_id),
    UNIQUE KEY uq_message_send_request_message (message_id),
    INDEX idx_bscope_message_send_requests (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_sessions (
    id CHAR(32) NOT NULL PRIMARY KEY,
    token_hash CHAR(64) NOT NULL,
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL,
    device_label VARCHAR(160) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME NOT NULL,
    revoked_at DATETIME NULL,
    UNIQUE KEY uq_user_sessions_brand_token (brand_id, token_hash),
    INDEX idx_user_sessions_brand_active (brand_id, user_id, revoked_at, expires_at),
    INDEX idx_user_sessions_active (user_id, revoked_at, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_session_devices (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    device_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    session_id CHAR(32) NOT NULL,
    INDEX idx_session_devices_session (session_id),
    INDEX idx_bscope_user_session_devices (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS phone_contacts (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  contact_key VARCHAR(320) NOT NULL,
  display_name VARCHAR(255) NULL,
  email VARCHAR(320) NULL,
  phone VARCHAR(100) NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  UNIQUE KEY uq_phone_contacts_user_key(user_id,contact_key),
  INDEX(user_id),
  INDEX(user_id,email),
  INDEX(user_id,phone),
    INDEX idx_bscope_phone_contacts (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS account_backup_settings (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    backup_account_email VARCHAR(190) NOT NULL,
    automatic_frequency ENUM('off','daily','weekly','monthly') NOT NULL DEFAULT 'off',
    include_videos TINYINT(1) NOT NULL DEFAULT 0,
    wifi_only TINYINT(1) NOT NULL DEFAULT 1,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_account_backup_settings_email (backup_account_email),
    INDEX idx_bscope_account_backup_settings (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS account_backups (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    version INT UNSIGNED NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    backup_size BIGINT UNSIGNED NOT NULL DEFAULT 0,
    last_backup_at DATETIME NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_account_backups_last_backup (last_backup_at),
    INDEX idx_bscope_account_backups (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS account_backup_versions (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    version INT UNSIGNED NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    backup_size BIGINT UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_account_backup_version (user_id, version),
    INDEX idx_account_backup_versions_user_created (user_id, created_at),
    INDEX idx_bscope_account_backup_versions (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- CloudComAI @Mentions foundation for eligible group/public-chat recipients.
-- Migration 026 is used by the open group attachment-access PR, so this feature
-- deliberately uses 027 to avoid colliding with that unmerged branch.
CREATE TABLE IF NOT EXISTS message_mentions (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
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
    INDEX idx_bscope_message_mentions (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS message_read_receipts (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    message_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    read_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (message_id, user_id),
    INDEX idx_message_read_receipts_user_message (user_id, message_id),
    INDEX idx_message_read_receipts_message_read_at (message_id, read_at),
    INDEX idx_bscope_message_read_receipts (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS trusted_users (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    owner_user_id BIGINT UNSIGNED NOT NULL,
    trusted_user_id BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (owner_user_id, trusted_user_id),
    INDEX idx_trusted_users_brand_pair (brand_id,owner_user_id,trusted_user_id),
    INDEX idx_trusted_users_trusted_user (trusted_user_id, owner_user_id),
    CONSTRAINT chk_trusted_users_not_self CHECK (owner_user_id <> trusted_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO schema_migrations (version, executed_at)
VALUES
    ('003_chat_attachments.sql', UTC_TIMESTAMP()),
    ('004_google_contacts_sync.sql', UTC_TIMESTAMP()),
    ('005_chat_user_states.sql', UTC_TIMESTAMP()),
    ('006_privacy_and_security.sql', UTC_TIMESTAMP()),
    ('007_password_recovery_sessions.sql', UTC_TIMESTAMP()),
    ('008_chat_notification_states.sql', UTC_TIMESTAMP()),
    ('009_utf8mb4_chat_content.sql', UTC_TIMESTAMP()),
    ('010_ensure_emoji_utf8mb4.sql', UTC_TIMESTAMP()),
    ('012_chat_lifecycle_controls.sql', UTC_TIMESTAMP()),
    ('013_public_city_chat_rooms.sql', UTC_TIMESTAMP()),
    ('014_friend_requests.sql', UTC_TIMESTAMP()),
    ('015_notification_delivery_queue.sql', UTC_TIMESTAMP()),
    ('016_account_backup.sql', UTC_TIMESTAMP()),
    ('017_message_read_receipts.sql', UTC_TIMESTAMP()),
    ('020_video_message_metadata.sql', UTC_TIMESTAMP()),
    ('021_public_chat_moderation.sql', UTC_TIMESTAMP()),
    ('022_public_language_chat_rooms.sql', UTC_TIMESTAMP()),
    ('023_trusted_users.sql', UTC_TIMESTAMP()),
    ('024_password_recovery_schema.sql', UTC_TIMESTAMP()),
    ('025_home_chat_list_indexes.sql', UTC_TIMESTAMP()),
    ('027_message_mentions.sql', UTC_TIMESTAMP()),
    ('028_public_chat_hidden_users.sql', UTC_TIMESTAMP()),
    ('029_group_description.sql', UTC_TIMESTAMP()),
    ('042_multi_brand_identity_foundation.sql', UTC_TIMESTAMP()),
    ('043_brand_scoped_recovery_and_otp.sql', UTC_TIMESTAMP()),
    ('044_brand_scoped_sessions.sql', UTC_TIMESTAMP()),
    ('045_brand_scoped_notifications.sql', UTC_TIMESTAMP()),
    ('057_texttora_brand_activation.sql', UTC_TIMESTAMP())
ON DUPLICATE KEY UPDATE executed_at = executed_at;

SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE IF NOT EXISTS public_chat_reports (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    chat_id BIGINT UNSIGNED NOT NULL,
    reporter_id BIGINT UNSIGNED NOT NULL,
    reported_user_id BIGINT UNSIGNED NOT NULL,
    message_id BIGINT UNSIGNED NULL,
    incident_key VARCHAR(128) NOT NULL,
    reason VARCHAR(80) NOT NULL,
    details VARCHAR(2000) NULL,
    status ENUM('valid','invalid','reviewed') NOT NULL DEFAULT 'valid',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at DATETIME NULL,
    reviewed_by BIGINT UNSIGNED NULL,
    UNIQUE KEY uq_public_chat_report_incident (chat_id,reporter_id,reported_user_id,incident_key),
    INDEX idx_public_chat_reports_target (chat_id,reported_user_id,status,created_at),
    INDEX idx_public_chat_reports_message (chat_id,message_id),
    INDEX idx_public_chat_reports_reporter (reporter_id,created_at),
    INDEX idx_bscope_public_chat_reports (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS public_chat_hidden_users (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL,
    hidden_user_id BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id,hidden_user_id),
    INDEX idx_public_chat_hidden_brand_pair (brand_id,user_id,hidden_user_id),
    INDEX idx_public_chat_hidden_target (hidden_user_id,user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS public_chat_restrictions (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    chat_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    blocked_at DATETIME NULL,
    blocked_until DATETIME NULL,
    reason VARCHAR(160) NULL,
    status ENUM('active','expired','removed','extended') NOT NULL DEFAULT 'active',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (chat_id,user_id),
    INDEX idx_public_chat_restrictions_active (user_id,status,blocked_until),
    INDEX idx_public_chat_restrictions_chat (chat_id,status,blocked_until),
    INDEX idx_bscope_public_chat_restrictions (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_chat_backgrounds (
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    backgrounds_json MEDIUMTEXT NOT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_user_chat_backgrounds_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_bscope_user_chat_backgrounds (brand_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- Brand-scoped private calling tables (feature flags remain disabled).
-- Phase 5/6: additive, brand-scoped private one-to-one calling sessions and signaling.
-- Version 058. Apply only after a verified backup and explicit deployment approval.
-- This migration does not enable calling; all runtime feature flags remain false.
CREATE TABLE IF NOT EXISTS private_call_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
  chat_id BIGINT UNSIGNED NOT NULL,
  caller_id BIGINT UNSIGNED NOT NULL,
  recipient_id BIGINT UNSIGNED NOT NULL,
  call_type ENUM('audio','video') NOT NULL,
  status ENUM('ringing','accepted','declined','missed','ended','failed') NOT NULL DEFAULT 'ringing',
  idempotency_key_hash CHAR(64) NOT NULL,
  request_hash CHAR(64) NOT NULL,
  event_seq BIGINT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  accepted_at DATETIME NULL,
  ended_at DATETIME NULL,
  expires_at DATETIME NOT NULL,
  duration_seconds INT UNSIGNED NULL,
  end_reason VARCHAR(32) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_private_call_sessions_brand_id (brand_id,id),
  UNIQUE KEY uq_private_call_idempotency (brand_id,caller_id,idempotency_key_hash),
  INDEX idx_private_call_recipient_incoming (brand_id,recipient_id,status,expires_at,id),
  INDEX idx_private_call_caller_active (brand_id,caller_id,status,expires_at),
  INDEX idx_private_call_recipient_active (brand_id,recipient_id,status,expires_at),
  INDEX idx_private_call_chat_created (brand_id,chat_id,created_at),
  INDEX idx_private_call_expiry (brand_id,status,expires_at),
  CONSTRAINT fk_private_call_sessions_brand FOREIGN KEY (brand_id) REFERENCES brands(id),
  CONSTRAINT fk_private_call_sessions_chat FOREIGN KEY (brand_id,chat_id) REFERENCES chats(brand_id,id),
  CONSTRAINT fk_private_call_sessions_caller FOREIGN KEY (brand_id,caller_id) REFERENCES users(brand_id,id),
  CONSTRAINT fk_private_call_sessions_recipient FOREIGN KEY (brand_id,recipient_id) REFERENCES users(brand_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS private_call_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
  call_id BIGINT UNSIGNED NOT NULL,
  sender_id BIGINT UNSIGNED NOT NULL,
  sequence_no BIGINT UNSIGNED NOT NULL,
  event_type ENUM('offer','answer','ice_candidate') NOT NULL,
  payload_json JSON NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_private_call_event_sequence (brand_id,call_id,sequence_no),
  INDEX idx_private_call_events_recipient_poll (brand_id,call_id,sequence_no),
  INDEX idx_private_call_events_sender_rate (brand_id,sender_id,created_at),
  INDEX idx_private_call_events_created (brand_id,created_at),
  CONSTRAINT fk_private_call_events_brand FOREIGN KEY (brand_id) REFERENCES brands(id),
  CONSTRAINT fk_private_call_events_session FOREIGN KEY (brand_id,call_id) REFERENCES private_call_sessions(brand_id,id) ON DELETE CASCADE,
  CONSTRAINT fk_private_call_events_sender FOREIGN KEY (brand_id,sender_id) REFERENCES users(brand_id,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
