-- Complete same-brand relationship enforcement for social graph, stories and user settings.
-- Existing cross-brand or orphaned relationships intentionally fail this migration.
-- The migration is safe to rerun; named indexes and foreign keys are checked.

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='stories');
SET @i=(SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='stories' AND index_name='uq_bscope_stories_brand_id');
SET @s=IF(@t=1 AND @i=0,'ALTER TABLE `stories` ADD UNIQUE KEY `uq_bscope_stories_brand_id` (brand_id,id)','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chat_members');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chats');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='chat_members' AND constraint_name='fk_bscope_chat_member_chat' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `chat_members` ADD CONSTRAINT `fk_bscope_chat_member_chat` FOREIGN KEY (brand_id,`chat_id`) REFERENCES `chats` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chat_members');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='chat_members' AND constraint_name='fk_bscope_chat_member_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `chat_members` ADD CONSTRAINT `fk_bscope_chat_member_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='friend_requests');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='friend_requests' AND constraint_name='fk_bscope_friend_request_requester' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `friend_requests` ADD CONSTRAINT `fk_bscope_friend_request_requester` FOREIGN KEY (brand_id,`requester_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='friend_requests');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='friend_requests' AND constraint_name='fk_bscope_friend_request_recipient' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `friend_requests` ADD CONSTRAINT `fk_bscope_friend_request_recipient` FOREIGN KEY (brand_id,`recipient_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_blocks');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_blocks' AND constraint_name='fk_bscope_user_block_owner' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `user_blocks` ADD CONSTRAINT `fk_bscope_user_block_owner` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_blocks');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_blocks' AND constraint_name='fk_bscope_user_block_target' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `user_blocks` ADD CONSTRAINT `fk_bscope_user_block_target` FOREIGN KEY (brand_id,`blocked_user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='trusted_users');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='trusted_users' AND constraint_name='fk_bscope_trusted_user_owner' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `trusted_users` ADD CONSTRAINT `fk_bscope_trusted_user_owner` FOREIGN KEY (brand_id,`owner_user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='trusted_users');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='trusted_users' AND constraint_name='fk_bscope_trusted_user_target' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `trusted_users` ADD CONSTRAINT `fk_bscope_trusted_user_target` FOREIGN KEY (brand_id,`trusted_user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='stories');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='stories' AND constraint_name='fk_bscope_story_owner' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `stories` ADD CONSTRAINT `fk_bscope_story_owner` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='story_views');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='stories');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='story_views' AND constraint_name='fk_bscope_story_view_story' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `story_views` ADD CONSTRAINT `fk_bscope_story_view_story` FOREIGN KEY (brand_id,`story_id`) REFERENCES `stories` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='story_views');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='story_views' AND constraint_name='fk_bscope_story_view_viewer' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `story_views` ADD CONSTRAINT `fk_bscope_story_view_viewer` FOREIGN KEY (brand_id,`viewer_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='story_groups');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='stories');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='story_groups' AND constraint_name='fk_bscope_story_group_story' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `story_groups` ADD CONSTRAINT `fk_bscope_story_group_story` FOREIGN KEY (brand_id,`story_id`) REFERENCES `stories` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='story_groups');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chats');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='story_groups' AND constraint_name='fk_bscope_story_group_chat' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `story_groups` ADD CONSTRAINT `fk_bscope_story_group_chat` FOREIGN KEY (brand_id,`chat_id`) REFERENCES `chats` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_story_hidden_contacts');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_story_hidden_contacts' AND constraint_name='fk_bscope_story_hidden_owner' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `user_story_hidden_contacts` ADD CONSTRAINT `fk_bscope_story_hidden_owner` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_story_hidden_contacts');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_story_hidden_contacts' AND constraint_name='fk_bscope_story_hidden_target' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `user_story_hidden_contacts` ADD CONSTRAINT `fk_bscope_story_hidden_target` FOREIGN KEY (brand_id,`hidden_user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='public_chat_hidden_users');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='public_chat_hidden_users' AND constraint_name='fk_bscope_public_hidden_owner' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `public_chat_hidden_users` ADD CONSTRAINT `fk_bscope_public_hidden_owner` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='public_chat_hidden_users');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='public_chat_hidden_users' AND constraint_name='fk_bscope_public_hidden_target' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `public_chat_hidden_users` ADD CONSTRAINT `fk_bscope_public_hidden_target` FOREIGN KEY (brand_id,`hidden_user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='profile_visibility');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='profile_visibility' AND constraint_name='fk_bscope_profile_visibility_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `profile_visibility` ADD CONSTRAINT `fk_bscope_profile_visibility_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_chat_backgrounds');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_chat_backgrounds' AND constraint_name='fk_bscope_chat_background_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `user_chat_backgrounds` ADD CONSTRAINT `fk_bscope_chat_background_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_privacy_settings');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_privacy_settings' AND constraint_name='fk_bscope_privacy_settings_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `user_privacy_settings` ADD CONSTRAINT `fk_bscope_privacy_settings_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_mfa_state');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_mfa_state' AND constraint_name='fk_bscope_mfa_state_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `user_mfa_state` ADD CONSTRAINT `fk_bscope_mfa_state_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_chat_preferences');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_chat_preferences' AND constraint_name='fk_bscope_chat_preferences_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `user_chat_preferences` ADD CONSTRAINT `fk_bscope_chat_preferences_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_session_versions');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_session_versions' AND constraint_name='fk_bscope_session_versions_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `user_session_versions` ADD CONSTRAINT `fk_bscope_session_versions_user` FOREIGN KEY (brand_id,`user_id`) REFERENCES `users` (brand_id,`id`) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

