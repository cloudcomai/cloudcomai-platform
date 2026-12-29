<?php
declare(strict_types=1);

if (getenv('CLOUDCOMAI_RUN_DB_TESTS') !== '1') {
    fwrite(STDERR, "Set CLOUDCOMAI_RUN_DB_TESTS=1 to run the MySQL brand migration integration test.\n");
    exit(1);
}

$password = getenv('CLOUDCOMAI_TEST_DB_PASSWORD') ?: '';
$database = 'cloudcomai_brand_' . bin2hex(random_bytes(6));
$admin = new PDO('mysql:host=127.0.0.1;charset=utf8mb4', 'root', $password, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
function check(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}

try {
    $admin->exec("CREATE DATABASE `$database` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $admin->exec("USE `$database`");
    $admin->exec("CREATE TABLE users (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(30) NULL,
        email VARCHAR(190) NULL,
        mobile VARCHAR(30) NULL,
        password_hash VARCHAR(255) NOT NULL,
        UNIQUE KEY user_id (user_id),
        UNIQUE KEY email (email),
        UNIQUE KEY mobile (mobile)
    ) ENGINE=InnoDB");
    $admin->exec("INSERT INTO users (user_id,email,mobile,password_hash) VALUES ('same-id','same@example.test','+15550000001','test-hash')");
    $admin->exec("CREATE TABLE otp_challenges (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        challenge_hash CHAR(64) NOT NULL,
        user_id BIGINT UNSIGNED NULL,
        purpose VARCHAR(40) NOT NULL,
        destination_email VARCHAR(190) NULL,
        destination_mobile VARCHAR(30) NULL,
        otp_hash CHAR(64) NOT NULL,
        attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
        expires_at DATETIME NOT NULL,
        consumed_at DATETIME NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_otp_challenges_hash (challenge_hash)
    ) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE password_reset_tokens (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NOT NULL,
        token_hash CHAR(64) NOT NULL,
        expires_at DATETIME NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        used_at DATETIME NULL,
        UNIQUE KEY uq_password_reset_token_hash (token_hash)
    ) ENGINE=InnoDB");
    $admin->exec("INSERT INTO otp_challenges (challenge_hash,user_id,purpose,otp_hash,expires_at) VALUES (REPEAT('a',64),1,'registration',REPEAT('b',60),UTC_TIMESTAMP()+INTERVAL 5 MINUTE)");
    $admin->exec("INSERT INTO password_reset_tokens (user_id,token_hash,expires_at) VALUES (1,REPEAT('c',64),UTC_TIMESTAMP()+INTERVAL 30 MINUTE)");
    $admin->exec("CREATE TABLE trusted_login_devices (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NOT NULL,
        token_hash CHAR(64) NOT NULL,
        device_label VARCHAR(160) NOT NULL,
        created_at DATETIME NOT NULL,
        last_used_at DATETIME NOT NULL,
        revoked_at DATETIME NULL,
        UNIQUE KEY uq_trusted_login_devices_token (token_hash)
    ) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE user_sessions (
        id CHAR(32) NOT NULL PRIMARY KEY,
        token_hash CHAR(64) NOT NULL,
        user_id BIGINT UNSIGNED NOT NULL,
        device_label VARCHAR(160) NOT NULL,
        created_at DATETIME NOT NULL,
        last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME NOT NULL,
        revoked_at DATETIME NULL,
        UNIQUE KEY uq_user_sessions_token (token_hash)
    ) ENGINE=InnoDB");
    $admin->exec("INSERT INTO trusted_login_devices(user_id,token_hash,device_label,created_at,last_used_at) VALUES(1,REPEAT('1',64),'Legacy device',UTC_TIMESTAMP(),UTC_TIMESTAMP())");
    $admin->exec("INSERT INTO user_sessions(id,token_hash,user_id,device_label,created_at,last_seen_at,expires_at) VALUES(REPEAT('2',32),REPEAT('2',64),1,'Legacy session',UTC_TIMESTAMP(),UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 1 DAY)");

    $migration = (string)file_get_contents(__DIR__ . '/../database/migrations/042_multi_brand_identity_foundation.sql');
    $admin->exec($migration);
    $admin->exec($migration); // Re-running must not duplicate columns, indexes, or constraints.
    $recoveryMigration = (string)file_get_contents(__DIR__ . '/../database/migrations/043_brand_scoped_recovery_and_otp.sql');
    $admin->exec($recoveryMigration);
    $admin->exec($recoveryMigration);
    $sessionMigration = (string)file_get_contents(__DIR__ . '/../database/migrations/044_brand_scoped_sessions.sql');
    $admin->exec($sessionMigration);
    $admin->exec($sessionMigration);
    check((int)$admin->query("SELECT brand_id FROM trusted_login_devices WHERE brand_id=1 AND token_hash=REPEAT('1',64)")->fetchColumn()===1,'Legacy trusted login devices must be backfilled to CloudComAI.');
    check((int)$admin->query("SELECT brand_id FROM user_sessions WHERE id=REPEAT('2',32)")->fetchColumn()===1,'Legacy sessions must be backfilled to CloudComAI.');

    // Legacy notification data is migrated into the CloudComAI partition.
    $admin->exec("CREATE TABLE notification_devices (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,platform ENUM('ANDROID','IOS') NOT NULL,token VARCHAR(512) NOT NULL,revoked_at DATETIME NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY uq_notification_device_token (token)) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE notification_history (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,category ENUM('message','group','attachment','system') NOT NULL,title VARCHAR(160) NOT NULL,body VARCHAR(500) NOT NULL,data_json JSON NULL,read_at DATETIME NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE notification_delivery_queue (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,notification_id BIGINT UNSIGNED NOT NULL,device_id BIGINT UNSIGNED NOT NULL,status ENUM('PENDING','SENT','FAILED') NOT NULL DEFAULT 'PENDING',attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,ticket_id VARCHAR(128) NULL,last_error VARCHAR(500) NULL,available_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,UNIQUE KEY uq_notification_delivery (notification_id,device_id)) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE user_notification_preferences (user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,enabled TINYINT(1) NOT NULL DEFAULT 1,message TINYINT(1) NOT NULL DEFAULT 1,`group` TINYINT(1) NOT NULL DEFAULT 1,attachment TINYINT(1) NOT NULL DEFAULT 1,`system` TINYINT(1) NOT NULL DEFAULT 1) ENGINE=InnoDB");
    $admin->exec("INSERT INTO notification_devices(user_id,platform,token) VALUES(1,'ANDROID','same-push-token')");
    $admin->exec("INSERT INTO notification_history(user_id,category,title,body) VALUES(1,'system','Legacy','Legacy notification')");
    $admin->exec("INSERT INTO notification_delivery_queue(notification_id,device_id) VALUES(1,1)");
    $admin->exec("INSERT INTO user_notification_preferences(user_id,enabled) VALUES(1,0)");
    $notificationMigration = (string)file_get_contents(__DIR__ . '/../database/migrations/045_brand_scoped_notifications.sql');
    $admin->exec($notificationMigration);
    $admin->exec($notificationMigration);



    $legacy = $admin->query("SELECT brand_id FROM users WHERE email='same@example.test'")->fetchColumn();
    check((int)$legacy === 1, 'Existing accounts must be backfilled to CloudComAI.');

    $admin->exec("INSERT INTO users (brand_id,user_id,email,mobile,password_hash) VALUES (2,'same-id','same@example.test','+15550000001','texttora-hash')");
    $count = (int)$admin->query("SELECT COUNT(*) FROM users WHERE email='same@example.test'")->fetchColumn();
    check($count === 2, 'The same email/mobile/User ID must be independently reusable in another brand.');

    $duplicateRejected = false;
    try {
        $admin->exec("INSERT INTO users (brand_id,user_id,email,mobile,password_hash) VALUES (1,'same-id','same@example.test','+15550000001','duplicate')");
    } catch (PDOException $error) {
        $duplicateRejected = $error->getCode() === '23000';
    }
    check($duplicateRejected, 'Duplicate account identifiers within one brand must be rejected.');

    $otpBrand = (int)$admin->query("SELECT brand_id FROM otp_challenges WHERE challenge_hash=REPEAT('a',64)")->fetchColumn();
    $resetBrand = (int)$admin->query("SELECT brand_id FROM password_reset_tokens WHERE token_hash=REPEAT('c',64)")->fetchColumn();
    check($otpBrand === 1, 'Existing OTP challenges must be backfilled to CloudComAI.');
    check($resetBrand === 1, 'Existing password reset tokens must be backfilled to CloudComAI.');
    $admin->exec("INSERT INTO otp_challenges (brand_id,challenge_hash,user_id,purpose,otp_hash,expires_at) VALUES (2,REPEAT('d',64),2,'registration',REPEAT('e',60),UTC_TIMESTAMP()+INTERVAL 5 MINUTE)");
    $admin->exec("INSERT INTO password_reset_tokens (brand_id,user_id,token_hash,expires_at) VALUES (2,2,REPEAT('f',64),UTC_TIMESTAMP()+INTERVAL 30 MINUTE)");
    check((int)$admin->query("SELECT COUNT(*) FROM otp_challenges WHERE challenge_hash=REPEAT('d',64) AND brand_id=2")->fetchColumn() === 1, 'TextTora OTP challenges must support a separate brand partition.');
    check((int)$admin->query("SELECT COUNT(*) FROM password_reset_tokens WHERE token_hash=REPEAT('f',64) AND brand_id=2")->fetchColumn() === 1, 'TextTora password reset tokens must support a separate brand partition.');
    check((int)$admin->query("SELECT brand_id FROM notification_devices WHERE token='same-push-token'")->fetchColumn() === 1, 'Legacy push devices must be backfilled to CloudComAI.');
    check((int)$admin->query("SELECT brand_id FROM notification_history WHERE title='Legacy'")->fetchColumn() === 1, 'Legacy notification history must be backfilled to CloudComAI.');
    check((int)$admin->query("SELECT brand_id FROM notification_delivery_queue WHERE notification_id=1")->fetchColumn() === 1, 'Legacy notification deliveries must be backfilled to CloudComAI.');
    check((int)$admin->query("SELECT brand_id FROM user_notification_preferences WHERE user_id=1")->fetchColumn() === 1, 'Legacy notification preferences must be backfilled to CloudComAI.');
    $admin->exec("INSERT INTO notification_devices (brand_id,user_id,platform,token) VALUES (2,2,'ANDROID','same-push-token')");
    $admin->exec("INSERT INTO user_notification_preferences (brand_id,user_id,enabled) VALUES (2,2,1)");
    check((int)$admin->query("SELECT COUNT(*) FROM notification_devices WHERE token='same-push-token'")->fetchColumn() === 2, 'Push token registration must be independently scoped by brand.');
    check((int)$admin->query("SELECT enabled FROM user_notification_preferences WHERE brand_id=2 AND user_id=2")->fetchColumn() === 1, 'TextTora notification preferences must be independent.');

    // Core chat tables are brand-aware and reject cross-brand membership/sending.
    $admin->exec("CREATE TABLE chats (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,type VARCHAR(20) NOT NULL,owner_id BIGINT UNSIGNED NULL,name VARCHAR(160) NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE chat_members (chat_id BIGINT UNSIGNED NOT NULL,user_id BIGINT UNSIGNED NOT NULL,status VARCHAR(20) NOT NULL DEFAULT 'active',PRIMARY KEY(chat_id,user_id)) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE messages (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,chat_id BIGINT UNSIGNED NOT NULL,sender_id BIGINT UNSIGNED NOT NULL,body TEXT NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB");
    $admin->exec("INSERT INTO chats(id,type,owner_id,name) VALUES(1,'group',1,'Legacy CloudComAI chat')");
    $admin->exec("INSERT INTO chat_members(chat_id,user_id,status) VALUES(1,1,'active')");
    $admin->exec("INSERT INTO messages(id,chat_id,sender_id,body) VALUES(1,1,1,'legacy message')");
    $chatMigration = (string)file_get_contents(__DIR__ . '/../database/migrations/046_brand_scoped_chat_core.sql');
    $admin->exec($chatMigration);
    $admin->exec($chatMigration);
    check((int)$admin->query("SELECT brand_id FROM chats WHERE id=1")->fetchColumn() === 1, 'Legacy chats must be backfilled to CloudComAI.');
    check((int)$admin->query("SELECT brand_id FROM chat_members WHERE chat_id=1 AND user_id=1")->fetchColumn() === 1, 'Legacy chat memberships must be backfilled to CloudComAI.');
    check((int)$admin->query("SELECT brand_id FROM messages WHERE id=1")->fetchColumn() === 1, 'Legacy messages must be backfilled to CloudComAI.');
    $admin->exec("INSERT INTO chats(id,type,owner_id,name) VALUES(2,'group',2,'TextTora chat')");
    $admin->exec("INSERT INTO chat_members(chat_id,user_id,status) VALUES(2,2,'active')");
    $admin->exec("INSERT INTO messages(id,chat_id,sender_id,body) VALUES(2,2,2,'TextTora message')");
    check((int)$admin->query("SELECT brand_id FROM chats WHERE id=2")->fetchColumn() === 2, 'New chats must inherit their owner brand.');
    check((int)$admin->query("SELECT brand_id FROM chat_members WHERE chat_id=2 AND user_id=2")->fetchColumn() === 2, 'Memberships must inherit the chat brand.');
    check((int)$admin->query("SELECT brand_id FROM messages WHERE id=2")->fetchColumn() === 2, 'Messages must inherit the chat brand.');
    $crossBrandMemberRejected = false;
    try { $admin->exec("INSERT INTO chat_members(chat_id,user_id,status) VALUES(2,1,'active')"); } catch (PDOException $error) { $crossBrandMemberRejected = true; }
    check($crossBrandMemberRejected, 'A user from another brand must not join a chat.');
    $crossBrandMessageRejected = false;
    try { $admin->exec("INSERT INTO messages(id,chat_id,sender_id,body) VALUES(3,2,1,'cross-brand message')"); } catch (PDOException $error) { $crossBrandMessageRejected = true; }
    check($crossBrandMessageRejected, 'A user from another brand must not send a chat message.');
    $admin->exec("SET @cloudcomai_brand_id=2");
    $wrongContextChatUpdateRejected=false;
    try{$admin->exec("UPDATE chats SET name='wrong-brand update' WHERE id=1");}catch(PDOException $error){$wrongContextChatUpdateRejected=true;}
    check($wrongContextChatUpdateRejected,'Chat updates must reject a different active brand even when the chat remains internally consistent.');
    $admin->exec("SET @cloudcomai_brand_id=2");
    $admin->exec("INSERT INTO chats(id,type,owner_id,name) VALUES(3,'public',NULL,'TextTora public room')");
    check((int)$admin->query("SELECT brand_id FROM chats WHERE id=3")->fetchColumn() === 2, 'Ownerless public rooms must use the request brand context.');

    // Social graph records are partitioned and relationship triggers reject cross-brand edges.
    $admin->exec("INSERT INTO users (brand_id,user_id,email,mobile,password_hash) VALUES (1,'cloud-friend','cloud-friend@example.test','+15550000003','friend-cloud')");
    $cloudFriendId = (int)$admin->lastInsertId();
    $admin->exec("INSERT INTO users (brand_id,user_id,email,mobile,password_hash) VALUES (2,'text-friend','text-friend@example.test','+15550000004','friend-text')");
    $textFriendId = (int)$admin->lastInsertId();
    $admin->exec("CREATE TABLE user_blocks (user_id BIGINT UNSIGNED NOT NULL,blocked_user_id BIGINT UNSIGNED NOT NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(user_id,blocked_user_id)) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE friend_requests (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,requester_id BIGINT UNSIGNED NOT NULL,recipient_id BIGINT UNSIGNED NOT NULL,status ENUM('pending','accepted','declined','blocked','cancelled') NOT NULL DEFAULT 'pending',created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,responded_at DATETIME NULL) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE trusted_users (owner_user_id BIGINT UNSIGNED NOT NULL,trusted_user_id BIGINT UNSIGNED NOT NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,PRIMARY KEY(owner_user_id,trusted_user_id),CHECK(owner_user_id<>trusted_user_id)) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE user_story_hidden_contacts (user_id BIGINT UNSIGNED NOT NULL,hidden_user_id BIGINT UNSIGNED NOT NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(user_id,hidden_user_id)) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE public_chat_hidden_users (user_id BIGINT UNSIGNED NOT NULL,hidden_user_id BIGINT UNSIGNED NOT NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(user_id,hidden_user_id)) ENGINE=InnoDB");
    $admin->exec("SET @cloudcomai_brand_id=1");
    $admin->exec("INSERT INTO user_blocks(user_id,blocked_user_id) VALUES(1,3)");
    $admin->exec("INSERT INTO friend_requests(requester_id,recipient_id) VALUES(1,3)");
    $admin->exec("INSERT INTO trusted_users(owner_user_id,trusted_user_id) VALUES(1,3)");
    $admin->exec("INSERT INTO user_story_hidden_contacts(user_id,hidden_user_id) VALUES(1,3)");
    $admin->exec("INSERT INTO public_chat_hidden_users(user_id,hidden_user_id) VALUES(1,3)");
    $socialMigration=(string)file_get_contents(__DIR__.'/../database/migrations/047_brand_scoped_social_graph.sql');
    $admin->exec($socialMigration);
    $admin->exec($socialMigration);
    check((int)$admin->query("SELECT brand_id FROM user_blocks WHERE user_id=1 AND blocked_user_id=3")->fetchColumn()===1,'Legacy blocks must be backfilled to CloudComAI.');
    check((int)$admin->query("SELECT brand_id FROM friend_requests WHERE requester_id=1 AND recipient_id=3")->fetchColumn()===1,'Legacy friend requests must be backfilled to CloudComAI.');
    check((int)$admin->query("SELECT brand_id FROM trusted_users WHERE owner_user_id=1 AND trusted_user_id=3")->fetchColumn()===1,'Legacy trusted-user relationships must be backfilled to CloudComAI.');
    $admin->exec("SET @cloudcomai_brand_id=2");
    $wrongContextSocialWriteRejected=false;
    try{$admin->exec("INSERT INTO friend_requests(requester_id,recipient_id) VALUES(3,1)");}catch(PDOException $error){$wrongContextSocialWriteRejected=true;}
    check($wrongContextSocialWriteRejected,'Social relationship writes must reject a different active brand even when both users share another brand.');
    $admin->exec("INSERT INTO user_blocks(user_id,blocked_user_id) VALUES(2,$textFriendId)");
    $admin->exec("INSERT INTO friend_requests(requester_id,recipient_id) VALUES(2,$textFriendId)");
    $admin->exec("INSERT INTO trusted_users(owner_user_id,trusted_user_id) VALUES(2,$textFriendId)");
    $admin->exec("INSERT INTO user_story_hidden_contacts(user_id,hidden_user_id) VALUES(2,$textFriendId)");
    $admin->exec("INSERT INTO public_chat_hidden_users(user_id,hidden_user_id) VALUES(2,$textFriendId)");
    check((int)$admin->query("SELECT brand_id FROM user_blocks WHERE user_id=2 AND blocked_user_id=$textFriendId")->fetchColumn()===2,'TextTora blocks must be stored in TextTora.');
    check((int)$admin->query("SELECT brand_id FROM friend_requests WHERE requester_id=2 AND recipient_id=$textFriendId")->fetchColumn()===2,'TextTora friend requests must be stored in TextTora.');
    $crossBrandRequestRejected=false;
    try{$admin->exec("INSERT INTO friend_requests(requester_id,recipient_id) VALUES(1,$textFriendId)");}catch(PDOException $error){$crossBrandRequestRejected=true;}
    check($crossBrandRequestRejected,'Cross-brand friend requests must be rejected.');
    $crossBrandBlockRejected=false;
    try{$admin->exec("INSERT INTO user_blocks(user_id,blocked_user_id) VALUES(2,$cloudFriendId)");}catch(PDOException $error){$crossBrandBlockRejected=true;}
    check($crossBrandBlockRejected,'Cross-brand block relationships must be rejected.');
    // Story owners, viewers and group audiences must share one brand.
    $admin->exec("CREATE TABLE stories (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,type VARCHAR(30) NOT NULL,content TEXT NOT NULL,audience VARCHAR(40) NOT NULL DEFAULT 'friends',created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,expires_at DATETIME NOT NULL,deleted_at DATETIME NULL) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE story_views (story_id BIGINT UNSIGNED NOT NULL,viewer_id BIGINT UNSIGNED NOT NULL,viewed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(story_id,viewer_id)) ENGINE=InnoDB");
    $admin->exec("CREATE TABLE story_groups (story_id BIGINT UNSIGNED NOT NULL,chat_id BIGINT UNSIGNED NOT NULL,PRIMARY KEY(story_id,chat_id)) ENGINE=InnoDB");
    $admin->exec("INSERT INTO stories(id,user_id,type,content,audience,expires_at) VALUES(1,1,'text','Legacy story','contacts',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 DAY))");
    $admin->exec("INSERT INTO story_views(story_id,viewer_id) VALUES(1,1)");
    $admin->exec("INSERT INTO story_groups(story_id,chat_id) VALUES(1,1)");
    // Minimal legacy fixtures for remaining brand-scoped account-owned tables.
    foreach (["user_mfa_state","user_chat_preferences","user_session_versions","message_user_states","chat_user_states","user_privacy_settings","group_invites","group_shortcuts","user_interests","polls","poll_options","poll_votes","live_locations","calls","group_attachment_access","message_attachments","attachment_download_requests","google_oauth_states","google_accounts","google_contacts","message_deletions","file_cleanup_queue","profile_visibility","saved_messages","group_role_events","message_send_requests","phone_contacts","account_backup_settings","account_backups","account_backup_versions","message_mentions","message_read_receipts","public_chat_reports","public_chat_restrictions","user_chat_backgrounds"] as $table) {
        $admin->exec("CREATE TABLE `$table` (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY) ENGINE=InnoDB");
    }
    $admin->exec("CREATE TABLE user_session_devices (device_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,session_id CHAR(32) NOT NULL,INDEX idx_session_devices_session (session_id)) ENGINE=InnoDB");
    $admin->exec("INSERT INTO user_session_devices(device_id,session_id) VALUES(1,REPEAT('2',32))");
    $remainingMigration=(string)file_get_contents(__DIR__.'/../database/migrations/050_brand_scope_remaining_account_data.sql');
    $admin->exec($remainingMigration);
    $admin->exec($remainingMigration);
    $admin->exec("SET @cloudcomai_brand_id=2");
    foreach (["user_mfa_state","user_chat_preferences","user_session_versions","message_user_states","chat_user_states","user_privacy_settings","group_invites","group_shortcuts","user_interests","polls","poll_options","poll_votes","live_locations","calls","group_attachment_access","message_attachments","attachment_download_requests","google_oauth_states","google_accounts","google_contacts","message_deletions","file_cleanup_queue","profile_visibility","saved_messages","group_role_events","message_send_requests","phone_contacts","account_backup_settings","account_backups","account_backup_versions","message_mentions","message_read_receipts","public_chat_reports","public_chat_restrictions","user_chat_backgrounds"] as $table) {
        $admin->exec("INSERT INTO `$table` () VALUES ()");
        $brandValue = (int)$admin->query("SELECT brand_id FROM `$table` ORDER BY id DESC LIMIT 1")->fetchColumn();
        check($brandValue === 2, "Remaining account-owned writes must inherit brand 2 for $table.");
        $admin->exec("UPDATE `$table` SET brand_id=1 ORDER BY id DESC LIMIT 1");
        $brandValue = (int)$admin->query("SELECT brand_id FROM `$table` ORDER BY id DESC LIMIT 1")->fetchColumn();
        check($brandValue === 2, "Remaining account-owned rows must not be reassigned across brands for $table.");
    }
    $admin->exec("SET @cloudcomai_brand_id=1");
    $storyMigration=(string)file_get_contents(__DIR__.'/../database/migrations/048_brand_scoped_stories.sql');
    $admin->exec($storyMigration);
    $admin->exec($storyMigration);
    check((int)$admin->query("SELECT brand_id FROM stories WHERE id=1")->fetchColumn()===1,'Legacy stories must be backfilled to CloudComAI.');
    check((int)$admin->query("SELECT brand_id FROM story_views WHERE story_id=1")->fetchColumn()===1,'Legacy story views must be backfilled to CloudComAI.');
    check((int)$admin->query("SELECT brand_id FROM story_groups WHERE story_id=1")->fetchColumn()===1,'Legacy story groups must be backfilled to CloudComAI.');
    $admin->exec("SET @cloudcomai_brand_id=2");
    $admin->exec("INSERT INTO stories(id,user_id,type,content,audience,expires_at) VALUES(2,2,'text','TextTora story','contacts',DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 DAY))");
    $admin->exec("INSERT INTO story_views(story_id,viewer_id) VALUES(2,$textFriendId)");
    $admin->exec("INSERT INTO story_groups(story_id,chat_id) VALUES(2,2)");
    check((int)$admin->query("SELECT brand_id FROM stories WHERE id=2")->fetchColumn()===2,'New TextTora stories must inherit the owner brand.');
    check((int)$admin->query("SELECT brand_id FROM story_views WHERE story_id=2")->fetchColumn()===2,'TextTora story views must remain in TextTora.');
    check((int)$admin->query("SELECT brand_id FROM story_groups WHERE story_id=2")->fetchColumn()===2,'TextTora story audiences must remain in TextTora.');
    $crossBrandStoryViewRejected=false;
    try{$admin->exec("INSERT INTO story_views(story_id,viewer_id) VALUES(2,1)");}catch(PDOException $error){$crossBrandStoryViewRejected=true;}
    check($crossBrandStoryViewRejected,'A user from another brand must not view a story.');
    $wrongContextStoryViewRejected=false;
    try{$admin->exec("INSERT INTO story_views(story_id,viewer_id) VALUES(1,3)");}catch(PDOException $error){$wrongContextStoryViewRejected=true;}
    check($wrongContextStoryViewRejected,'Story-view writes must reject a different active brand even when story and viewer share another brand.');
    $crossBrandStoryGroupRejected=false;
    try{$admin->exec("INSERT INTO story_groups(story_id,chat_id) VALUES(2,1)");}catch(PDOException $error){$crossBrandStoryGroupRejected=true;}
    check($crossBrandStoryGroupRejected,'A story must not target a group from another brand.');

    // Build the legacy Creator Clicks schema, then apply its brand migration twice.
    foreach (['033_creator_clicks.sql','034_creator_clicks_lifecycle.sql','035_creator_clicks_background_image.sql','036_creator_clicks_recovery.sql','037_creator_clicks_audience_permissions.sql','038_creator_clicks_integrity.sql','039_creator_clicks_comment_replies.sql','040_creator_clicks_post_editing.sql','041_creator_clicks_safety_controls.sql'] as $file) {
        $admin->exec((string)file_get_contents(__DIR__ . '/../database/migrations/' . $file));
    }
    $admin->exec("SET @cloudcomai_brand_id=1");
    $admin->exec("INSERT INTO creator_clicks_profiles(user_id,channel_id,display_name) VALUES(1,'11111111-1111-4111-8111-111111111111','Legacy CloudComAI creator')");
    $admin->exec("INSERT INTO creator_clicks_follows(follower_id,creator_id) VALUES(3,1)");
    $creatorMigration=(string)file_get_contents(__DIR__.'/../database/migrations/049_brand_scoped_creator_clicks.sql');
    $admin->exec($creatorMigration);
    $admin->exec($creatorMigration);
    check((int)$admin->query("SELECT brand_id FROM creator_clicks_profiles WHERE user_id=1")->fetchColumn()===1,'Legacy Creator Clicks profiles must be backfilled to CloudComAI.');
    check((int)$admin->query("SELECT brand_id FROM creator_clicks_follows WHERE follower_id=3 AND creator_id=1")->fetchColumn()===1,'Legacy Creator Clicks follows must be backfilled to CloudComAI.');
    $admin->exec("SET @cloudcomai_brand_id=2");
    $admin->exec("INSERT INTO creator_clicks_profiles(user_id,channel_id,display_name) VALUES(2,'22222222-2222-4222-8222-222222222222','TextTora creator')");
    $admin->exec("INSERT INTO creator_clicks_follows(follower_id,creator_id) VALUES(2,$textFriendId)");
    check((int)$admin->query("SELECT brand_id FROM creator_clicks_profiles WHERE user_id=2")->fetchColumn()===2,'TextTora Creator Clicks profiles must remain in TextTora.');
    check((int)$admin->query("SELECT brand_id FROM creator_clicks_follows WHERE follower_id=2 AND creator_id=$textFriendId")->fetchColumn()===2,'TextTora Creator Clicks follows must remain in TextTora.');
    $crossBrandCreatorFollowRejected=false;
    try{$admin->exec("INSERT INTO creator_clicks_follows(follower_id,creator_id) VALUES(2,1)");}catch(PDOException $error){$crossBrandCreatorFollowRejected=true;}
    check($crossBrandCreatorFollowRejected,'Creator Clicks must reject cross-brand follows.');
    $wrongContextCreatorFollowRejected=false;
    try{$admin->exec("INSERT INTO creator_clicks_follows(follower_id,creator_id) VALUES(3,1)");}catch(PDOException $error){$wrongContextCreatorFollowRejected=true;}
    check($wrongContextCreatorFollowRejected,'Creator Clicks writes must match the active request brand even when both referenced users share another brand.');
    $admin->exec("SET @cloudcomai_brand_id=1");

    $admin->exec("INSERT INTO trusted_login_devices (brand_id,user_id,token_hash,device_label,created_at,last_used_at) VALUES (2,2,REPEAT('1',64),'TextTora device',UTC_TIMESTAMP(),UTC_TIMESTAMP())");
    $admin->exec("INSERT INTO user_sessions (id,token_hash,brand_id,user_id,device_label,created_at,expires_at) VALUES (REPEAT('3',32),REPEAT('2',64),2,2,'TextTora session',UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 1 DAY)");
    check((int)$admin->query("SELECT brand_id FROM trusted_login_devices WHERE brand_id=2 AND token_hash=REPEAT('1',64)")->fetchColumn() === 2, 'Trusted login devices must retain their brand partition.');
    check((int)$admin->query("SELECT brand_id FROM user_sessions WHERE brand_id=2 AND token_hash=REPEAT('2',64)")->fetchColumn() === 2, 'Sessions must retain their brand partition.');
    $admin->exec("SET @cloudcomai_brand_id=1");
    $registryFkMigration=(string)file_get_contents(__DIR__.'/../database/migrations/051_brand_registry_foreign_keys.sql');
    $admin->exec($registryFkMigration);
    $admin->exec($registryFkMigration);
    preg_match_all("/table_name='([^']+)'/", $registryFkMigration, $fkTables);
    foreach (array_unique($fkTables[1]) as $table) {
        $fkName = 'fk_brand_scope_' . $table;
        $fkCheck = $admin->prepare("SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema=DATABASE() AND table_name=? AND constraint_name=? AND constraint_type='FOREIGN KEY'");
        $fkCheck->execute([$table,$fkName]);
        check((int)$fkCheck->fetchColumn() === 1, "Brand registry foreign key must exist for $table.");
    }

    $relationshipMigration=(string)file_get_contents(__DIR__.'/../database/migrations/052_brand_relationship_foreign_keys.sql');
    $admin->exec($relationshipMigration);
    $admin->exec($relationshipMigration);
    $admin->exec("INSERT INTO notification_history(brand_id,user_id,category,title,body) VALUES(2,2,'system','TextTora notification','TextTora notification body')");
    $textNotificationId=(int)$admin->lastInsertId();
    $textDeviceId=(int)$admin->query("SELECT id FROM notification_devices WHERE brand_id=2 AND user_id=2 LIMIT 1")->fetchColumn();
    $admin->exec("INSERT INTO notification_delivery_queue(brand_id,notification_id,device_id) VALUES(2,$textNotificationId,$textDeviceId)");
    $admin->exec("SET @cloudcomai_brand_id=2");
    $admin->exec("INSERT INTO user_session_devices(brand_id,device_id,session_id) VALUES(2,$textDeviceId,REPEAT('3',32))");
    $admin->exec("DELETE FROM user_session_devices WHERE device_id=1");
    $relationshipChecks = [
        ["INSERT INTO otp_challenges(brand_id,challenge_hash,user_id,purpose,otp_hash,expires_at) VALUES(1,REPEAT('9',64),2,'registration',REPEAT('8',60),UTC_TIMESTAMP()+INTERVAL 5 MINUTE)", "OTP challenge must not reference a user from another brand."],
        ["INSERT INTO password_reset_tokens(brand_id,user_id,token_hash,expires_at) VALUES(1,2,REPEAT('7',64),UTC_TIMESTAMP()+INTERVAL 30 MINUTE)", "Password reset token must not reference a user from another brand."],
        ["INSERT INTO trusted_login_devices(brand_id,user_id,token_hash,device_label,created_at,last_used_at) VALUES(1,2,REPEAT('6',64),'cross-brand',UTC_TIMESTAMP(),UTC_TIMESTAMP())", "Remembered device must not reference a user from another brand."],
        ["INSERT INTO user_sessions(id,token_hash,brand_id,user_id,device_label,created_at,expires_at) VALUES(REPEAT('4',32),REPEAT('4',64),1,2,'cross-brand',UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 1 DAY)", "Session must not reference a user from another brand."],
        ["INSERT INTO notification_devices(brand_id,user_id,platform,token) VALUES(1,2,'ANDROID','cross-brand-token')", "Notification device must not reference a user from another brand."],
        ["INSERT INTO notification_history(brand_id,user_id,category,title,body) VALUES(1,2,'system','cross-brand','cross-brand')", "Notification history must not reference a user from another brand."],
        ["INSERT INTO user_notification_preferences(brand_id,user_id,enabled) VALUES(1,2,1)", "Notification preferences must not reference a user from another brand."],
        ["INSERT INTO notification_delivery_queue(brand_id,notification_id,device_id) VALUES(1,1,$textDeviceId)", "Notification delivery must not mix brands."],
        ["INSERT INTO user_session_devices(brand_id,device_id,session_id) VALUES(2,1,REPEAT('2',32))", "Session-device mapping must not mix brands."]
    ];
    foreach ($relationshipChecks as [$sql,$message]) {
        $rejected=false;
        try { $admin->exec($sql); } catch (PDOException $error) { $rejected=true; }
        check($rejected,$message);
    }
    $nullUserOtp=$admin->prepare("INSERT INTO otp_challenges(brand_id,challenge_hash,user_id,purpose,otp_hash,expires_at) VALUES(2,?,NULL,'registration',?,UTC_TIMESTAMP()+INTERVAL 5 MINUTE)");
    $nullUserOtp->execute([str_repeat('5',64),str_repeat('4',60)]);
    check((int)$admin->query("SELECT COUNT(*) FROM otp_challenges WHERE brand_id=2 AND user_id IS NULL AND challenge_hash=REPEAT('5',64)")->fetchColumn()===1,'Registration OTP challenges without a user must remain supported.');
    $relationshipFkNames=['fk_bscope_otp_user','fk_bscope_password_reset_user','fk_bscope_trusted_device_user','fk_bscope_session_user','fk_bscope_notification_device_user','fk_bscope_notification_history_user','fk_bscope_notification_preferences_user','fk_bscope_delivery_notification','fk_bscope_delivery_device','fk_bscope_session_device_device','fk_bscope_session_device_session'];
    foreach($relationshipFkNames as $fkName){
        $fkCheck=$admin->prepare("SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema=DATABASE() AND constraint_name=? AND constraint_type='FOREIGN KEY'");
        $fkCheck->execute([$fkName]);
        check((int)$fkCheck->fetchColumn()===1,"Brand relationship foreign key must exist: $fkName");
    }

    $admin->exec("SET @cloudcomai_brand_id=99");
    $unknownBrandRejected=false;
    try{$admin->exec("INSERT INTO user_mfa_state () VALUES ()");}catch(PDOException $error){$unknownBrandRejected=true;}
    check($unknownBrandRejected,'Customer data must not reference an unregistered brand.');
    $admin->exec("SET @cloudcomai_brand_id=1");
    $activationMigration = (string)file_get_contents(__DIR__ . '/../database/migrations/057_texttora_brand_activation.sql');
    $admin->exec($activationMigration);
    $admin->exec($activationMigration);
    $brand = $admin->query("SELECT enabled FROM brands WHERE brand_key='texttora'")->fetchColumn();
    check((int)$brand === 1, 'The activation migration must enable the registered TextTora brand idempotently.');

    // Exercise the consolidated fresh-install schema followed by the same
    // ordered migration discovery used by backend/scripts/migrate.php.
    $freshDatabase='cloudcomai_fresh_' . bin2hex(random_bytes(6));
    $admin->exec("CREATE DATABASE `$freshDatabase` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $admin->exec("USE `$freshDatabase`");
    $freshInstall=(string)file_get_contents(__DIR__.'/../database/fresh-install.sql');
    $admin->exec($freshInstall);
    $migrationFiles=glob(__DIR__.'/../database/migrations/*.sql');
    sort($migrationFiles,SORT_STRING);
    foreach($migrationFiles as $migrationFile){
        $version=basename($migrationFile);
        $applied=$admin->prepare('SELECT COUNT(*) FROM schema_migrations WHERE version=?');
        $applied->execute([$version]);
        if((int)$applied->fetchColumn()===1) continue;
        $admin->exec((string)file_get_contents($migrationFile));
        $record=$admin->prepare('INSERT INTO schema_migrations(version,executed_at) VALUES(?,UTC_TIMESTAMP())');
        $record->execute([$version]);
    }
    foreach(range(42,57) as $number){
        $version=sprintf('%03d_', $number);
        $applied=$admin->prepare('SELECT COUNT(*) FROM schema_migrations WHERE version LIKE ?');
        $applied->execute([$version.'%']);
        check((int)$applied->fetchColumn()===1,"Fresh install must record migration $version after ordered upgrade.");
    }
    $freshTriggers=(int)$admin->query("SELECT COUNT(*) FROM information_schema.triggers WHERE trigger_schema=DATABASE() AND trigger_name LIKE '%_brand_scope'")->fetchColumn();
    check($freshTriggers===56,'Fresh install plus migrations must install all 56 brand relationship triggers.');
    $freshRegistryFks=(int)$admin->query("SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema=DATABASE() AND constraint_type='FOREIGN KEY' AND constraint_name LIKE 'fk_brand_scope_%'")->fetchColumn();
    check($freshRegistryFks>=60,'Fresh install plus migrations must install the brand registry foreign keys.');
    $freshRelationshipFks=(int)$admin->query("SELECT COUNT(*) FROM information_schema.table_constraints WHERE constraint_schema=DATABASE() AND constraint_type='FOREIGN KEY' AND constraint_name LIKE 'fk_bscope_%'")->fetchColumn();
    check($freshRelationshipFks===83,'Fresh install plus migrations must install all 83 same-brand relationship foreign keys.');
    $idempotencyPk=$admin->query("SELECT GROUP_CONCAT(column_name ORDER BY seq_in_index) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='message_send_requests' AND index_name='PRIMARY'")->fetchColumn();
    check($idempotencyPk==='brand_id,user_id,client_id','Message retry keys must be unique within a brand, not across all brands.');
    check((int)$admin->query("SELECT enabled FROM brands WHERE brand_key='texttora'")->fetchColumn()===1,'Fresh install must register TextTora as enabled.');
    $tombstoneFk=(int)$admin->query("SELECT COUNT(*) FROM information_schema.key_column_usage WHERE constraint_schema=DATABASE() AND table_name='message_deletions' AND column_name='message_id' AND referenced_table_name='messages'")->fetchColumn();
    check($tombstoneFk===0,'Durable message tombstones must not depend on physically retained messages.');
    // Polls, options and votes must reference same-brand parents and users.
    $admin->exec("INSERT INTO users (brand_id,name,email,password_hash,dob,gender) VALUES (1,'Cloud poll owner','poll-cloud@example.test','hash-cloud','1990-01-01','Male'),(2,'Text poll owner','poll-text@example.test','hash-text','1990-01-01','Male')");
    $cloudPollUser=(int)$admin->query("SELECT id FROM users WHERE email='poll-cloud@example.test'")->fetchColumn();
    $textPollUser=(int)$admin->query("SELECT id FROM users WHERE email='poll-text@example.test'")->fetchColumn();
    $admin->exec("SET @cloudcomai_brand_id=1");
    $admin->exec("INSERT INTO message_send_requests (brand_id,user_id,client_id,request_hash) VALUES (1,$cloudPollUser,'same-client-key',REPEAT('a',64))");
    $admin->exec("SET @cloudcomai_brand_id=2");
    $admin->exec("INSERT INTO message_send_requests (brand_id,user_id,client_id,request_hash) VALUES (2,$textPollUser,'same-client-key',REPEAT('b',64))");
    check((int)$admin->query("SELECT COUNT(*) FROM message_send_requests WHERE client_id='same-client-key'")->fetchColumn()===2,'Different brands must be able to reuse the same message idempotency key.');
    $admin->exec("SET @cloudcomai_brand_id=1");
    $admin->exec("INSERT INTO chats (brand_id,type,owner_id) VALUES (1,'group',$cloudPollUser)");
    $cloudPollChat=(int)$admin->lastInsertId();
    $admin->exec("INSERT INTO polls (chat_id,creator_id,question) VALUES ($cloudPollChat,$cloudPollUser,'CloudComAI poll')");
    $cloudPollId=(int)$admin->lastInsertId();
    $admin->exec("SET @cloudcomai_brand_id=2");
    $admin->exec("INSERT INTO chats (brand_id,type,owner_id) VALUES (2,'group',$textPollUser)");
    $textPollChat=(int)$admin->lastInsertId();
    $admin->exec("INSERT INTO polls (chat_id,creator_id,question) VALUES ($textPollChat,$textPollUser,'TextTora poll')");
    $textPollId=(int)$admin->lastInsertId();
    $admin->exec("INSERT INTO poll_options (poll_id,option_text,display_order) VALUES ($textPollId,'Yes',1)");
    $textOptionId=(int)$admin->lastInsertId();
    $admin->exec("INSERT INTO poll_votes (poll_id,option_id,user_id) VALUES ($textPollId,$textOptionId,$textPollUser)");
    check((int)$admin->query("SELECT brand_id FROM poll_votes WHERE poll_id=$textPollId AND option_id=$textOptionId AND user_id=$textPollUser")->fetchColumn()===2,'TextTora poll votes must inherit the poll brand.');
    $crossBrandPollRejected=false;
    try{$admin->exec("INSERT INTO polls (chat_id,creator_id,question) VALUES ($cloudPollChat,$textPollUser,'Cross-brand poll')");}catch(PDOException $error){$crossBrandPollRejected=true;}
    check($crossBrandPollRejected,'A poll must not reference a chat from another brand.');
    $crossBrandOptionRejected=false;
    try{$admin->exec("INSERT INTO poll_options (poll_id,option_text,display_order) VALUES (1,'Wrong brand',1)");}catch(PDOException $error){$crossBrandOptionRejected=true;}
    check($crossBrandOptionRejected,'A poll option must not reference a poll from another brand.');
    $crossBrandVoteRejected=false;
    try{$admin->exec("INSERT INTO poll_votes (poll_id,option_id,user_id) VALUES ($textPollId,$textOptionId,$cloudPollUser)");}catch(PDOException $error){$crossBrandVoteRejected=true;}
    check($crossBrandVoteRejected,'A poll vote must not reference a voter from another brand.');
    $admin->exec("SET @cloudcomai_brand_id=1");
    $wrongContextPollRejected=false;
    try{$admin->exec("UPDATE polls SET question='wrong context' WHERE id=$textPollId");}catch(PDOException $error){$wrongContextPollRejected=true;}
    check($wrongContextPollRejected,'Poll updates must reject a different active brand.');

    $socialRelationshipChecks = [
        ["INSERT INTO chat_members (chat_id,brand_id,user_id,role,status) VALUES ($cloudPollChat,2,$textPollUser,'member','active')", "Chat membership must not cross brands."],
        ["INSERT INTO friend_requests (brand_id,requester_id,recipient_id,status) VALUES (2,$textPollUser,$cloudPollUser,'pending')", "Friend requests must not cross brands."],
        ["INSERT INTO user_blocks (brand_id,user_id,blocked_user_id) VALUES (2,$textPollUser,$cloudPollUser)", "User blocks must not cross brands."],
        ["INSERT INTO trusted_users (brand_id,owner_user_id,trusted_user_id) VALUES (2,$textPollUser,$cloudPollUser)", "Trusted-user relationships must not cross brands."],
        ["INSERT INTO user_story_hidden_contacts (brand_id,user_id,hidden_user_id) VALUES (2,$textPollUser,$cloudPollUser)", "Story hidden contacts must not cross brands."],
        ["INSERT INTO public_chat_hidden_users (brand_id,user_id,hidden_user_id) VALUES (2,$textPollUser,$cloudPollUser)", "Public-chat hidden users must not cross brands."]
    ];
    foreach($socialRelationshipChecks as [$sql,$message]){
        $rejected=false;
        try{$admin->exec($sql);}catch(PDOException $error){$rejected=true;}
        check($rejected,$message);
    }
    $admin->exec("SET @cloudcomai_brand_id=2");
    $admin->exec("INSERT INTO stories (brand_id,user_id,type,content,expires_at) VALUES (2,$textPollUser,'text','TextTora story',UTC_TIMESTAMP()+INTERVAL 1 DAY)");
    $textStoryId=(int)$admin->lastInsertId();
    $crossBrandStoryViewRejected=false;
    try{$admin->exec("INSERT INTO story_views (brand_id,story_id,viewer_id) VALUES (2,$textStoryId,$cloudPollUser)");}catch(PDOException $error){$crossBrandStoryViewRejected=true;}
    check($crossBrandStoryViewRejected,'Story views must not reference viewers from another brand.');
    $crossBrandStoryGroupRejected=false;
    try{$admin->exec("INSERT INTO story_groups (brand_id,story_id,chat_id) VALUES (2,$textStoryId,$cloudPollChat)");}catch(PDOException $error){$crossBrandStoryGroupRejected=true;}
    check($crossBrandStoryGroupRejected,'Story audiences must not reference chats from another brand.');

    echo "brand_migration_integration_test.php passed\n";
} finally {
    $admin->exec("DROP DATABASE IF EXISTS `$database`");
    if(isset($freshDatabase)) $admin->exec("DROP DATABASE IF EXISTS `$freshDatabase`");
}
