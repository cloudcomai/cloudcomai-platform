-- Enforce same-brand ownership for remaining account, chat, message, media and integration relationships.
-- This complements API scoping with composite foreign keys. Existing orphaned or
-- cross-brand rows intentionally stop this migration; they must be reconciled, not hidden.
-- Re-running the migration is safe: supporting indexes and constraints are name-checked.
-- Older Google integration tables used signed BIGINT user IDs; normalize them to
-- the users.id unsigned type before adding composite foreign keys.
ALTER TABLE google_oauth_states MODIFY user_id BIGINT UNSIGNED NOT NULL;
ALTER TABLE google_accounts MODIFY user_id BIGINT UNSIGNED NOT NULL;
ALTER TABLE google_contacts MODIFY user_id BIGINT UNSIGNED NOT NULL;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='messages');
SET @i=(SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='messages' AND index_name='uq_bscope_messages_brand_id');
SET @s=IF(@t=1 AND @i=0,'ALTER TABLE `messages` ADD UNIQUE KEY `uq_bscope_messages_brand_id` (brand_id,id)','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_attachments');
SET @i=(SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='message_attachments' AND index_name='uq_bscope_attachments_brand_id');
SET @s=IF(@t=1 AND @i=0,'ALTER TABLE `message_attachments` ADD UNIQUE KEY `uq_bscope_attachments_brand_id` (brand_id,id)','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='google_accounts');
SET @i=(SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='google_accounts' AND index_name='uq_bscope_google_accounts_brand_id');
SET @s=IF(@t=1 AND @i=0,'ALTER TABLE `google_accounts` ADD UNIQUE KEY `uq_bscope_google_accounts_brand_id` (brand_id,id)','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='live_locations');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chats');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='live_locations' AND constraint_name='fk_bscope_live_location_chat' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `live_locations` ADD CONSTRAINT `fk_bscope_live_location_chat` FOREIGN KEY (brand_id,`chat_id`) REFERENCES `chats` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='live_locations');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='live_locations' AND constraint_name='fk_bscope_live_location_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `live_locations` ADD CONSTRAINT `fk_bscope_live_location_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='calls');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='calls' AND constraint_name='fk_bscope_call_caller' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `calls` ADD CONSTRAINT `fk_bscope_call_caller` FOREIGN KEY (brand_id,`caller_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='calls');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='calls' AND constraint_name='fk_bscope_call_recipient' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `calls` ADD CONSTRAINT `fk_bscope_call_recipient` FOREIGN KEY (brand_id,`recipient_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='group_invites');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chats');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='group_invites' AND constraint_name='fk_bscope_group_invite_chat' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `group_invites` ADD CONSTRAINT `fk_bscope_group_invite_chat` FOREIGN KEY (brand_id,`chat_id`) REFERENCES `chats` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='group_invites');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='group_invites' AND constraint_name='fk_bscope_group_invite_creator' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `group_invites` ADD CONSTRAINT `fk_bscope_group_invite_creator` FOREIGN KEY (brand_id,`created_by`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='group_attachment_access');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chats');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='group_attachment_access' AND constraint_name='fk_bscope_group_attachment_chat' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `group_attachment_access` ADD CONSTRAINT `fk_bscope_group_attachment_chat` FOREIGN KEY (brand_id,`chat_id`) REFERENCES `chats` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='group_attachment_access');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='group_attachment_access' AND constraint_name='fk_bscope_group_attachment_creator' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `group_attachment_access` ADD CONSTRAINT `fk_bscope_group_attachment_creator` FOREIGN KEY (brand_id,`created_by`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_attachments');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='messages');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_attachments' AND constraint_name='fk_bscope_attachment_message' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `message_attachments` ADD CONSTRAINT `fk_bscope_attachment_message` FOREIGN KEY (brand_id,`message_id`) REFERENCES `messages` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='attachment_download_requests');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_attachments');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='attachment_download_requests' AND constraint_name='fk_bscope_download_request_attachment' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `attachment_download_requests` ADD CONSTRAINT `fk_bscope_download_request_attachment` FOREIGN KEY (brand_id,`attachment_id`) REFERENCES `message_attachments` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='attachment_download_requests');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='attachment_download_requests' AND constraint_name='fk_bscope_download_requester' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `attachment_download_requests` ADD CONSTRAINT `fk_bscope_download_requester` FOREIGN KEY (brand_id,`requester_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='attachment_download_requests');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='attachment_download_requests' AND constraint_name='fk_bscope_download_request_sender' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `attachment_download_requests` ADD CONSTRAINT `fk_bscope_download_request_sender` FOREIGN KEY (brand_id,`sender_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='saved_messages');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='saved_messages' AND constraint_name='fk_bscope_saved_message_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `saved_messages` ADD CONSTRAINT `fk_bscope_saved_message_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='saved_messages');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='messages');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='saved_messages' AND constraint_name='fk_bscope_saved_message_message' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `saved_messages` ADD CONSTRAINT `fk_bscope_saved_message_message` FOREIGN KEY (brand_id,`message_id`) REFERENCES `messages` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_read_receipts');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='messages');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_read_receipts' AND constraint_name='fk_bscope_read_receipt_message' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `message_read_receipts` ADD CONSTRAINT `fk_bscope_read_receipt_message` FOREIGN KEY (brand_id,`message_id`) REFERENCES `messages` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_read_receipts');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_read_receipts' AND constraint_name='fk_bscope_read_receipt_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `message_read_receipts` ADD CONSTRAINT `fk_bscope_read_receipt_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_mentions');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chats');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_mentions' AND constraint_name='fk_bscope_mention_chat' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `message_mentions` ADD CONSTRAINT `fk_bscope_mention_chat` FOREIGN KEY (brand_id,`chat_id`) REFERENCES `chats` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_mentions');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='messages');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_mentions' AND constraint_name='fk_bscope_mention_message' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `message_mentions` ADD CONSTRAINT `fk_bscope_mention_message` FOREIGN KEY (brand_id,`message_id`) REFERENCES `messages` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_mentions');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_mentions' AND constraint_name='fk_bscope_mention_sender' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `message_mentions` ADD CONSTRAINT `fk_bscope_mention_sender` FOREIGN KEY (brand_id,`sender_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_mentions');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_mentions' AND constraint_name='fk_bscope_mention_recipient' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `message_mentions` ADD CONSTRAINT `fk_bscope_mention_recipient` FOREIGN KEY (brand_id,`recipient_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='group_shortcuts');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='group_shortcuts' AND constraint_name='fk_bscope_group_shortcut_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `group_shortcuts` ADD CONSTRAINT `fk_bscope_group_shortcut_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='group_shortcuts');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chats');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='group_shortcuts' AND constraint_name='fk_bscope_group_shortcut_chat' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `group_shortcuts` ADD CONSTRAINT `fk_bscope_group_shortcut_chat` FOREIGN KEY (brand_id,`chat_id`) REFERENCES `chats` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_interests');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_interests' AND constraint_name='fk_bscope_user_interest_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `user_interests` ADD CONSTRAINT `fk_bscope_user_interest_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='account_backup_settings');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='account_backup_settings' AND constraint_name='fk_bscope_backup_settings_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `account_backup_settings` ADD CONSTRAINT `fk_bscope_backup_settings_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='account_backups');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='account_backups' AND constraint_name='fk_bscope_account_backup_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `account_backups` ADD CONSTRAINT `fk_bscope_account_backup_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='account_backup_versions');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='account_backup_versions' AND constraint_name='fk_bscope_backup_version_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `account_backup_versions` ADD CONSTRAINT `fk_bscope_backup_version_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='google_oauth_states');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='google_oauth_states' AND constraint_name='fk_bscope_google_oauth_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `google_oauth_states` ADD CONSTRAINT `fk_bscope_google_oauth_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='google_accounts');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='google_accounts' AND constraint_name='fk_bscope_google_account_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `google_accounts` ADD CONSTRAINT `fk_bscope_google_account_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='google_contacts');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='google_accounts');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='google_contacts' AND constraint_name='fk_bscope_google_contact_account' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `google_contacts` ADD CONSTRAINT `fk_bscope_google_contact_account` FOREIGN KEY (brand_id,`google_account_id`) REFERENCES `google_accounts` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='google_contacts');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='google_contacts' AND constraint_name='fk_bscope_google_contact_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `google_contacts` ADD CONSTRAINT `fk_bscope_google_contact_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_deletions');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='messages');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_deletions' AND constraint_name='fk_bscope_message_deletion_message' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `message_deletions` ADD CONSTRAINT `fk_bscope_message_deletion_message` FOREIGN KEY (brand_id,`message_id`) REFERENCES `messages` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_deletions');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chats');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_deletions' AND constraint_name='fk_bscope_message_deletion_chat' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `message_deletions` ADD CONSTRAINT `fk_bscope_message_deletion_chat` FOREIGN KEY (brand_id,`chat_id`) REFERENCES `chats` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='public_chat_restrictions');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chats');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='public_chat_restrictions' AND constraint_name='fk_bscope_public_restriction_chat' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `public_chat_restrictions` ADD CONSTRAINT `fk_bscope_public_restriction_chat` FOREIGN KEY (brand_id,`chat_id`) REFERENCES `chats` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='public_chat_restrictions');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='public_chat_restrictions' AND constraint_name='fk_bscope_public_restriction_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `public_chat_restrictions` ADD CONSTRAINT `fk_bscope_public_restriction_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='public_chat_reports');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chats');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='public_chat_reports' AND constraint_name='fk_bscope_public_report_chat' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `public_chat_reports` ADD CONSTRAINT `fk_bscope_public_report_chat` FOREIGN KEY (brand_id,`chat_id`) REFERENCES `chats` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='public_chat_reports');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='public_chat_reports' AND constraint_name='fk_bscope_public_report_reporter' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `public_chat_reports` ADD CONSTRAINT `fk_bscope_public_report_reporter` FOREIGN KEY (brand_id,`reporter_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='public_chat_reports');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='public_chat_reports' AND constraint_name='fk_bscope_public_report_target' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `public_chat_reports` ADD CONSTRAINT `fk_bscope_public_report_target` FOREIGN KEY (brand_id,`reported_user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='public_chat_reports');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='public_chat_reports' AND constraint_name='fk_bscope_public_report_reviewer' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `public_chat_reports` ADD CONSTRAINT `fk_bscope_public_report_reviewer` FOREIGN KEY (brand_id,`reviewed_by`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='public_chat_reports');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='messages');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='public_chat_reports' AND constraint_name='fk_bscope_public_report_message' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `public_chat_reports` ADD CONSTRAINT `fk_bscope_public_report_message` FOREIGN KEY (brand_id,`message_id`) REFERENCES `messages` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='group_role_events');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chats');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='group_role_events' AND constraint_name='fk_bscope_group_role_event_chat' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `group_role_events` ADD CONSTRAINT `fk_bscope_group_role_event_chat` FOREIGN KEY (brand_id,`chat_id`) REFERENCES `chats` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='group_role_events');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='group_role_events' AND constraint_name='fk_bscope_group_role_event_actor' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `group_role_events` ADD CONSTRAINT `fk_bscope_group_role_event_actor` FOREIGN KEY (brand_id,`actor_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='group_role_events');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='group_role_events' AND constraint_name='fk_bscope_group_role_event_previous_owner' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `group_role_events` ADD CONSTRAINT `fk_bscope_group_role_event_previous_owner` FOREIGN KEY (brand_id,`previous_owner_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='group_role_events');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='group_role_events' AND constraint_name='fk_bscope_group_role_event_new_owner' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `group_role_events` ADD CONSTRAINT `fk_bscope_group_role_event_new_owner` FOREIGN KEY (brand_id,`new_owner_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='phone_contacts');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='phone_contacts' AND constraint_name='fk_bscope_phone_contact_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `phone_contacts` ADD CONSTRAINT `fk_bscope_phone_contact_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_send_requests');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_send_requests' AND constraint_name='fk_bscope_message_send_request_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `message_send_requests` ADD CONSTRAINT `fk_bscope_message_send_request_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_send_requests');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='messages');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_send_requests' AND constraint_name='fk_bscope_message_send_request_message' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `message_send_requests` ADD CONSTRAINT `fk_bscope_message_send_request_message` FOREIGN KEY (brand_id,`message_id`) REFERENCES `messages` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chat_user_states');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chats');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='chat_user_states' AND constraint_name='fk_bscope_chat_user_state_chat' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `chat_user_states` ADD CONSTRAINT `fk_bscope_chat_user_state_chat` FOREIGN KEY (brand_id,`chat_id`) REFERENCES `chats` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chat_user_states');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='chat_user_states' AND constraint_name='fk_bscope_chat_user_state_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `chat_user_states` ADD CONSTRAINT `fk_bscope_chat_user_state_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_user_states');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='messages');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_user_states' AND constraint_name='fk_bscope_message_user_state_message' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `message_user_states` ADD CONSTRAINT `fk_bscope_message_user_state_message` FOREIGN KEY (brand_id,`message_id`) REFERENCES `messages` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_user_states');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_user_states' AND constraint_name='fk_bscope_message_user_state_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `message_user_states` ADD CONSTRAINT `fk_bscope_message_user_state_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

