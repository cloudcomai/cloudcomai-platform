<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/brand_context.php';
require_once __DIR__ . '/../lib/google_contacts.php';

function fail(string $message, int $status = 400): never {
    throw new RuntimeException($status . ':' . $message);
}
function check(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}

putenv('SUPPORT_EMAIL=');
putenv('TEXTTORA_GOOGLE_CLIENT_SECRET=');

$config = ['app' => [
    'web_url' => 'https://legacy-cloudcomai.example/app/',
    'base_url' => 'https://legacy-cloudcomai.example/api/',
    'mail_from' => 'legacy-support@cloudcomai.example',
    'brands' => [
        'cloudcomai' => ['id' => 1, 'enabled' => true, 'name' => 'CloudComAI', 'hosts' => ['www.cloudcomai.com', 'localhost']],
        'texttora' => ['id' => 2, 'enabled' => false, 'name' => 'TextTora', 'web_url' => 'https://www.texttora.example', 'base_url' => '', 'mail_from' => '', 'hosts' => ['texttora.example']],
    ],
]];

$_SERVER['HTTP_HOST'] = 'www.cloudcomai.com';
check(current_brand_key() === 'cloudcomai', 'CloudComAI host did not resolve.');
check(current_brand_id() === 1, 'CloudComAI brand ID did not resolve.');
check(current_brand_name() === 'CloudComAI', 'CloudComAI display name did not resolve.');
check(current_brand_web_url() === 'https://legacy-cloudcomai.example/app/', 'CloudComAI legacy web URL fallback must remain available.');
check(current_brand_api_base_url() === 'https://legacy-cloudcomai.example/api', 'CloudComAI legacy API URL fallback must remain available.');
check(current_brand_mail_from() === 'legacy-support@cloudcomai.example', 'CloudComAI legacy sender fallback must remain available.');
check(str_ends_with(brand_upload_directory('users'), '/uploads/users'), 'CloudComAI must preserve its legacy profile-media path.');
require_enabled_brand();

putenv('SUPPORT_EMAIL=shared-support@cloudcomai.example');
check(current_brand_mail_from() === 'shared-support@cloudcomai.example', 'CloudComAI must use the shared support-email environment setting.');
$_SERVER['HTTP_HOST'] = 'texttora.example';
check(current_brand_name() === 'TextTora', 'TextTora display name did not resolve.');
check(current_brand_web_url() === 'https://www.texttora.example', 'TextTora web URL must come from its own brand configuration.');
check(current_brand_api_base_url() === '', 'TextTora must not inherit the legacy CloudComAI API URL.');
check(current_brand_mail_from() === 'shared-support@cloudcomai.example', 'TextTora must use the same shared support-email setting as CloudComAI.');
putenv('SUPPORT_EMAIL=');
check(str_ends_with(brand_upload_directory('users'), '/uploads/brands/texttora/users'), 'TextTora profile media must use a separate storage directory.');
try {
    require_enabled_brand();
    throw new RuntimeException('Disabled TextTora brand unexpectedly passed the release gate.');
} catch (RuntimeException $error) {
    check(str_contains($error->getMessage(), '503:This application is not available yet'), 'Disabled brand returned the wrong failure.');
}

// Production TextTora hostnames must both resolve, including a normal host:port header.
$config['app']['brands']['texttora']['hosts'] = ['www.texttora.com', 'texttora.com'];
$_SERVER['HTTP_HOST'] = 'WWW.TEXTTORA.COM';
check(current_brand_key() === 'texttora', 'The production TextTora www hostname must resolve case-insensitively.');
$_SERVER['HTTP_HOST'] = 'www.texttora.com:8080';
check(current_brand_key() === 'texttora', 'The production TextTora hostname must resolve when a port is present.');
$_SERVER['HTTP_HOST'] = 'texttora.com';
check(current_brand_key() === 'texttora', 'The production TextTora apex hostname must resolve.');

$_SERVER['HTTP_HOST'] = 'attacker.example';
try {
    current_brand_key();
    throw new RuntimeException('Unregistered host unexpectedly resolved a brand.');
} catch (RuntimeException $error) {
    check(str_contains($error->getMessage(), '421:Unknown application host'), 'Unknown host returned the wrong failure.');
}

$_SERVER['HTTP_HOST'] = 'www.cloudcomai.com';
$_SERVER['HTTP_X_BRAND'] = 'texttora';
check(current_brand_key() === 'cloudcomai', 'Client brand headers must be ignored.');

$exampleConfig = require __DIR__ . '/../config/config.example.php';
check(($exampleConfig['app']['brands']['texttora']['enabled'] ?? false) === true, 'TextTora must be enabled in the deployable backend configuration.');
check(($exampleConfig['app']['brands']['texttora']['base_url'] ?? '') === 'http://www.texttora.com/apiapp/api', 'TextTora API base URL must use its own HTTP hostname and the shared API path.');
check(in_array('www.texttora.com', $exampleConfig['app']['brands']['texttora']['hosts'] ?? [], true), 'TextTora www hostname must be included in the deployable host allowlist.');
check(in_array('texttora.com', $exampleConfig['app']['brands']['texttora']['hosts'] ?? [], true), 'TextTora apex hostname must be included in the deployable host allowlist.');
check(in_array('http://www.texttora.com', $exampleConfig['app']['allowed_origins'], true), 'TextTora HTTP origin must be permitted while SSL is deferred.');

$config['google'] = ['brands' => ['texttora' => ['client_id' => 'texttora-client-id', 'redirect_uri' => 'https://www.texttora.com/apiapp/api/v1/integrations/google/callback']]];
putenv('TEXTTORA_GOOGLE_CLIENT_SECRET=texttora-test-secret');
$_SERVER['HTTP_HOST'] = 'texttora.example';
$google = google_config();
check(($google['client_secret'] ?? '') === 'texttora-test-secret', 'TextTora Google OAuth must read its client secret from the server environment.');
putenv('TEXTTORA_GOOGLE_CLIENT_SECRET=');
try {
    google_config();
    throw new RuntimeException('TextTora Google OAuth unexpectedly accepted a missing environment secret.');
} catch (RuntimeException $error) {
    check(str_contains($error->getMessage(), '503:Google integration is not configured'), 'Missing TextTora OAuth secret must fail closed.');
}
$_SERVER['HTTP_HOST'] = 'www.cloudcomai.com';

$root = dirname(__DIR__);
$fresh = (string)file_get_contents($root . '/database/fresh-install.sql');
$schema = (string)file_get_contents($root . '/sql/schema.sql');
$bootstrap = (string)file_get_contents($root . '/lib/bootstrap.php');
check(str_contains($bootstrap, "SELECT enabled FROM brands WHERE id=? AND brand_key=? LIMIT 1"), 'Every database-backed API route must enforce the database brand activation gate.');
check(str_contains($bootstrap, 'configured_brands()[$brandKey]') && str_contains($bootstrap, "This application is not available yet"), 'Every database-backed API route must also enforce the server-configured brand activation gate.');
$publicCallback = (string)file_get_contents($root . '/api/google/callback.php');
check(strpos($publicCallback, 'require_enabled_brand();') < strpos($publicCallback, 'google_callback_page('), 'Google OAuth callback must reject disabled brands before processing callback state.');
$mediaEndpoint = (string)file_get_contents($root . '/api/media.php');
$mediaUploadEndpoint = (string)file_get_contents($root . '/api/media_upload.php');
$groupsEndpoint = (string)file_get_contents($root . '/api/groups.php');
$attachmentEndpoint = (string)file_get_contents($root . '/api/attachment.php');
$messageEndpoint = (string)file_get_contents($root . '/api/messages.php');
$pollEndpoint = (string)file_get_contents($root . '/api/polls.php');
$brandContextSource = (string)file_get_contents($root . '/lib/brand_context.php');
check(str_contains($brandContextSource, 'SELECT enabled FROM brands WHERE id=? AND brand_key=?'), 'The database brand registry must also gate brand availability.');
check(str_contains($mediaEndpoint, 'require_enabled_brand()') && str_contains($mediaEndpoint, 'brand_id=?'), 'Public profile media must enforce enabled-brand ownership.');
check(str_contains($mediaUploadEndpoint, 'current_brand_api_base_url()') && str_contains($mediaUploadEndpoint, 'Media URL is not configured for this brand'), 'Profile and group media URLs must use the active brand API URL and fail closed when absent.');
check(str_contains($groupsEndpoint, 'current_brand_web_url()') && !str_contains($groupsEndpoint, "\$config['app']['web_url']"), 'Group invitation links must use the active brand web URL, not the global CloudComAI URL.');
check(str_contains($attachmentEndpoint, 'brand_attachment_absolute_path((string)$a[\'storage_path\']'), 'Attachment downloads must validate the physical file belongs to the active brand.');
check(substr_count($pollEndpoint, 'pv.brand_id=po.brand_id') === 2, 'Every poll vote aggregate must join votes within the poll brand.');
check(str_contains($attachmentEndpoint, 'brand_attachment_absolute_path($thumbnailPath'), 'Attachment thumbnails must validate the physical file belongs to the active brand.');
check(str_contains($messageEndpoint, 'brand_attachment_absolute_path((string)$attachmentPath'), 'Message deletion must not unlink another brand\'s attachment file.');
check(str_contains($bootstrap, 'function token_for(int $userId, int $sessionVersion = 0): string') && str_contains($bootstrap, 'current_brand_key()'), 'New authentication tokens must include their issuing brand.');
check(str_contains($bootstrap, 'hash_equals(current_brand_key(), $tokenBrand)'), 'Authentication must reject tokens issued for another brand.');
check(str_contains($bootstrap, "WHERE u.id=? AND u.brand_id=?"), 'Authenticated user lookup must be scoped by brand.');
check(str_contains($bootstrap, "Legacy tokens have no brand claim and are accepted only for CloudComAI"), 'Legacy tokens must remain CloudComAI-only.');
$migration = (string)file_get_contents($root . '/database/migrations/042_multi_brand_identity_foundation.sql');
$sessionMigration = (string)file_get_contents($root . '/database/migrations/044_brand_scoped_sessions.sql');
$remainingMigration = (string)file_get_contents($root . '/database/migrations/050_brand_scope_remaining_account_data.sql');
foreach ([$fresh, $schema] as $sql) {
    check(str_contains($sql, 'uq_users_brand_email'), 'Fresh-install schema must enforce brand-scoped account uniqueness.');
    check(str_contains($sql, 'brand_id BIGINT UNSIGNED NOT NULL'), 'Fresh-install users must have a brand_id.');
}
check(str_contains($fresh, "'042_multi_brand_identity_foundation.sql'"), 'Fresh-install schema must baseline migration 042.');
check(str_contains($migration, 'information_schema.statistics'), 'Migration must detect existing index names before altering them.');
check(str_contains($fresh, 'idx_otp_challenges_brand_user_purpose'), 'Fresh-install OTP challenges must be brand-scoped.');
check(str_contains($fresh, 'idx_password_reset_brand_user'), 'Fresh-install password reset tokens must be brand-scoped.');
check(str_contains($fresh, '043_brand_scoped_recovery_and_otp.sql'), 'Fresh-install schema must baseline brand-scoped recovery migration.');
check(substr_count($fresh, "('045_brand_scoped_notifications.sql'") === 1, 'Fresh-install schema must baseline the notification migration exactly once.');
check(str_contains($fresh, 'uq_notification_device_brand_token'), 'Fresh-install push tokens must be unique within each brand.');
check(str_contains($fresh, 'idx_notification_history_brand_unread'), 'Fresh-install notification history must be indexed by brand.');
check(str_contains($fresh, 'PRIMARY KEY (brand_id, user_id)'), 'Fresh-install notification preferences must be brand-scoped.');
check(str_contains($fresh, 'uq_chats_brand_id_id'), 'Fresh-install chats must have a brand-scoped identity index.');
check(str_contains($fresh, 'idx_chat_members_brand_user'), 'Fresh-install chat memberships must be indexed by brand.');
check(str_contains($fresh, 'idx_messages_brand_chat'), 'Fresh-install messages must be indexed by brand and chat.');
check(!str_contains($fresh, "('047_brand_scoped_social_graph.sql'"), 'Fresh install must execute social graph migration triggers.');
check(str_contains($fresh, 'idx_friend_requests_brand_requester'), 'Friend requests must be indexed by brand.');
check(str_contains($fresh, 'idx_user_blocks_brand_pair'), 'User blocks must be indexed by brand.');
check(str_contains($fresh, 'idx_trusted_users_brand_pair'), 'Trusted-user relationships must be indexed by brand.');
check(!str_contains($fresh, "('048_brand_scoped_stories.sql'"), 'Fresh install must execute story migration triggers.');
check(str_contains($fresh, 'idx_stories_brand_owner_expiry'), 'Stories must be indexed by brand and owner.');
check(str_contains($fresh, 'idx_story_views_brand_viewer'), 'Story views must be indexed by brand.');
check(str_contains($fresh, 'idx_story_groups_brand_chat'), 'Story group audiences must be indexed by brand.');
check(str_contains($fresh, 'uq_trusted_login_devices_brand_token'), 'Remembered-device tokens must be unique within each brand.');
check(str_contains($fresh, 'uq_user_sessions_brand_token'), 'Session token hashes must be unique within each brand.');
check(str_contains($sessionMigration, 'DROP INDEX uq_trusted_login_devices_token'), 'Session migration must remove legacy global remembered-device token uniqueness.');
check(str_contains($sessionMigration, 'uq_trusted_login_devices_brand_token'), 'Session migration must add brand-scoped remembered-device token uniqueness.');
check(str_contains($sessionMigration, 'uq_user_sessions_brand_token'), 'Session migration must add brand-scoped session token uniqueness.');
foreach (['user_mfa_state','user_chat_preferences','message_user_states','chat_user_states','polls','live_locations','calls','message_attachments','google_contacts','account_backups','message_mentions','message_read_receipts','public_chat_reports','public_chat_restrictions','user_chat_backgrounds'] as $table) {
    check(str_contains($remainingMigration, $table), 'Remaining account-data migration must cover ' . $table . '.');
}
$remainingTables = ['user_mfa_state','user_chat_preferences','user_session_versions','message_user_states','chat_user_states','user_privacy_settings','group_invites','group_shortcuts','user_interests','polls','poll_options','poll_votes','live_locations','calls','group_attachment_access','message_attachments','attachment_download_requests','google_oauth_states','google_accounts','google_contacts','message_deletions','file_cleanup_queue','profile_visibility','saved_messages','group_role_events','message_send_requests','user_session_devices','phone_contacts','account_backup_settings','account_backups','account_backup_versions','message_mentions','message_read_receipts','public_chat_reports','public_chat_restrictions','user_chat_backgrounds'];
foreach ($remainingTables as $table) {
    $pattern = '/CREATE TABLE IF NOT EXISTS `?' . preg_quote($table, '/') . '`?\\s*\\((.*?)\\)\\s*ENGINE=/s';
    check(preg_match($pattern, $fresh, $match) === 1, 'Fresh-install schema must define ' . $table . '.');
    check(preg_match('/\\bbrand_id\\s+BIGINT UNSIGNED NOT NULL DEFAULT 1\\b/i', $match[1]) === 1, 'Fresh-install ' . $table . ' must include its CloudComAI brand partition.');
    check(str_contains($match[1], 'idx_bscope_' . $table), 'Fresh-install ' . $table . ' must include its brand index.');
}
$chatMigration = (string)file_get_contents($root . '/database/migrations/046_brand_scoped_chat_core.sql');
$socialMigration = (string)file_get_contents($root . '/database/migrations/047_brand_scoped_social_graph.sql');
$storyMigration = (string)file_get_contents($root . '/database/migrations/048_brand_scoped_stories.sql');
$creatorMigration = (string)file_get_contents($root . '/database/migrations/049_brand_scoped_creator_clicks.sql');
$registryFkMigration = (string)file_get_contents($root . '/database/migrations/051_brand_registry_foreign_keys.sql');
check(str_contains($chatMigration, '@cloudcomai_brand_id=OLD.brand_id'), 'Chat updates must enforce the active brand context.');
check(str_contains($socialMigration, '@cloudcomai_brand_id='), 'Social relationship triggers must enforce the active brand context.');
check(str_contains($storyMigration, '@cloudcomai_brand_id='), 'Story triggers must enforce the active brand context.');
check(str_contains($creatorMigration, '@cloudcomai_brand_id='), 'Creator Clicks triggers must enforce the active brand context.');
check(str_contains($remainingMigration, '@cloudcomai_brand_id=OLD.brand_id'), 'Remaining account-data updates must enforce the active brand context.');
check(str_contains($registryFkMigration, 'FOREIGN KEY (brand_id) REFERENCES brands(id)'), 'All customer-owned tables must reference the registered brand.');
check(!str_contains($fresh, "('051_brand_registry_foreign_keys.sql'"), 'Fresh installs must execute brand registry foreign keys after all scoped tables exist.');

$googleConfigSource = (string)file_get_contents($root . '/lib/google_contacts.php');
$googleCallbackSource = (string)file_get_contents($root . '/api/google/callback.php');
check(str_contains($googleConfigSource, "\$googleRoot['brands'][\$brandKey]") || str_contains($googleConfigSource, "\$googleRoot['brands'][\$brandKey]"), 'Google OAuth must resolve a separate client configuration for each brand.');
check(str_contains($googleConfigSource, "\$brandKey === 'cloudcomai'"), 'Only CloudComAI may fall back to legacy top-level Google OAuth configuration.');
check(str_contains($googleCallbackSource, "\$config['app']['brands'][\$brandKey]"), 'Google OAuth callback must return to the active brand web URL.');
check(str_contains($googleCallbackSource, "\$brandKey . '-google'"), 'Google OAuth postMessage event must be brand-specific.');
$googleStatus = (string)file_get_contents($root . '/api/google/status.php');
$googleContacts = (string)file_get_contents($root . '/api/google/contacts.php');
$friendRequests = (string)file_get_contents($root . '/api/friend_requests.php');
$contactsApi = (string)file_get_contents($root . '/api/contacts.php');
$creatorClicksApi = (string)file_get_contents($root . '/api/creator_clicks.php');
$chatsApi = (string)file_get_contents($root . '/api/chats.php');
$readReceiptsApi = (string)file_get_contents($root . '/api/message_read_receipts.php');
$phoneContactsApi = (string)file_get_contents($root . '/api/phone_contacts.php');
$publicChatsApi = (string)file_get_contents($root . '/api/public_chats.php');
$storyAccess = (string)file_get_contents($root . '/lib/story_access.php');
$backupSource = (string)file_get_contents($root . '/lib/account_backup.php');
$backupApiSource = (string)file_get_contents($root . '/api/backup.php');
$retentionSource = (string)file_get_contents($root . '/lib/retention.php');
$accountBackupCron = (string)file_get_contents($root . '/cron/account_backups.php');
$rotateLogsCron = (string)file_get_contents($root . '/cron/rotate_logs.php');
check(substr_count($googleStatus, "execute([current_brand_id(),(int)\$user['id']])") === 2, 'Google status queries must bind both brand and account IDs.');
check(str_contains($googleContacts, "execute([current_brand_id(),(int)\$user['id']])"), 'Google contacts count must bind brand and account IDs.');
check(str_contains($googleContacts, 'bindValue(4, $offset, PDO::PARAM_INT)'), 'Google contacts pagination must bind brand, account, page size and offset.');
check(str_contains($friendRequests, '$incoming->execute([current_brand_id(),$viewerId,$viewerId]);'), 'Incoming friend request query must bind exactly its brand and user parameters.');
check(str_contains($friendRequests, "\$block->execute([current_brand_id(),\$viewerId,(int)\$request['requester_id']]);"), 'Blocking a friend request must create a brand-scoped block.');
check(str_contains($contactsApi, '$friendStmt->execute([$userId,current_brand_id(),$userId,$userId,$userId,$userId]);'), 'Accepted friend contact lookup must bind exactly its SQL parameters.');
check(str_contains($creatorClicksApi, 'WHERE user_id=? AND brand_id=? AND channel_deleted_at IS NULL'), 'Creator Clicks publishing must verify the profile in the active brand.');
check(str_contains($creatorClicksApi, 'u.id=c.author_id AND u.brand_id=c.brand_id'), 'Creator Clicks comments must join authors within the post brand.');
check(str_contains($creatorClicksApi, '$webBase = rtrim(current_brand_web_url(), \'/\');') && !str_contains($creatorClicksApi, 'CLOUDCOMAI_WEB_BASE_URL'), 'Creator Clicks share links must use the active brand web URL and never fall back across brands.');
check(str_contains($creatorClicksApi, 'r.brand_id=p.brand_id AND r.post_id=p.id') && str_contains($creatorClicksApi, 'v.brand_id=p.brand_id AND v.post_id=p.id'), 'Creator Clicks feed aggregates must stay within the post brand.');
check(str_contains($chatsApi, 'other_privacy.user_id=other_user.id AND other_privacy.brand_id=other_user.brand_id'), 'Chat presence privacy must join settings within the active brand.');
check(str_contains($readReceiptsApi, 'u.id=r.user_id AND u.brand_id=r.brand_id'), 'Read receipts must resolve participant names within the receipt brand.');
check(str_contains($phoneContactsApi, 'ON u.brand_id=pc.brand_id'), 'Phone contact matching must resolve accounts only within the active brand.');
check(str_contains($publicChatsApi, "brand_upload_directory('users')"), 'Public room avatars must resolve from the active brand storage namespace.');
check(str_contains($storyAccess, 'brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1'), 'Runtime story-group table creation must include brand ownership.');
check(str_contains($backupSource, 'cloudcomai-backup:v2:'), 'New backup encryption must authenticate the active brand.');
check(str_contains($backupSource, "'format' => current_brand_key() . '-chat-backup'"), 'Backup payload format must be brand-specific.');
check(str_contains($backupSource, "!== (current_brand_key() . '-chat-backup')"), 'Restore must reject backup payloads from another brand.');
check(str_contains($backupApiSource, "\$payload['format'] = current_brand_key() . '-account-backup'"), 'Downloadable JSON export format must be brand-specific.');
check(str_contains($backupApiSource, "current_brand_key() . '-account-backup-'"), 'Downloadable JSON filename must be brand-specific.');
check(str_contains($backupSource, 'current_brand_id() === 1'), 'Legacy backup decryption must remain CloudComAI-only.');
check(str_contains($backupSource, "DIRECTORY_SEPARATOR . 'brands'"), 'Additional brands must use isolated backup directories.');
check(str_contains($backupSource, 'brand_attachment_path_is_current($relative)'), 'Backup attachment reads must validate the active brand namespace.');
check(str_contains($retentionSource, 'brand_attachment_path_is_current((string)$relative)'), 'Retention cleanup must validate the active brand namespace.');
check(str_contains($accountBackupCron, "PHP_SAPI !== 'cli'"), 'Account backup cron must reject HTTP execution.');
check(str_contains($rotateLogsCron, "PHP_SAPI !== 'cli'"), 'Log rotation cron must reject HTTP execution.');


echo "brand_context_test.php passed\n";
