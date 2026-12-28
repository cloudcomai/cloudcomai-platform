-- Enforce that every customer-owned row references a registered brand.
-- Relationship triggers in 046-050 validate owner/related IDs; these foreign
-- keys prevent rows from entering an unknown or deleted brand. Missing optional
-- feature tables are skipped so older installations remain upgradeable.
SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='account_backup_settings');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='account_backup_settings' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='account_backup_settings' AND constraint_name='fk_brand_scope_account_backup_settings' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `account_backup_settings` ADD CONSTRAINT `fk_brand_scope_account_backup_settings` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='account_backup_versions');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='account_backup_versions' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='account_backup_versions' AND constraint_name='fk_brand_scope_account_backup_versions' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `account_backup_versions` ADD CONSTRAINT `fk_brand_scope_account_backup_versions` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='account_backups');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='account_backups' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='account_backups' AND constraint_name='fk_brand_scope_account_backups' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `account_backups` ADD CONSTRAINT `fk_brand_scope_account_backups` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='attachment_download_requests');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='attachment_download_requests' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='attachment_download_requests' AND constraint_name='fk_brand_scope_attachment_download_requests' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `attachment_download_requests` ADD CONSTRAINT `fk_brand_scope_attachment_download_requests` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='calls');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='calls' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='calls' AND constraint_name='fk_brand_scope_calls' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `calls` ADD CONSTRAINT `fk_brand_scope_calls` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chat_members');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='chat_members' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='chat_members' AND constraint_name='fk_brand_scope_chat_members' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `chat_members` ADD CONSTRAINT `fk_brand_scope_chat_members` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chat_user_states');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='chat_user_states' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='chat_user_states' AND constraint_name='fk_brand_scope_chat_user_states' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `chat_user_states` ADD CONSTRAINT `fk_brand_scope_chat_user_states` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='chats');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='chats' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='chats' AND constraint_name='fk_brand_scope_chats' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `chats` ADD CONSTRAINT `fk_brand_scope_chats` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='creator_clicks_blocks');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='creator_clicks_blocks' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='creator_clicks_blocks' AND constraint_name='fk_brand_scope_creator_clicks_blocks' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `creator_clicks_blocks` ADD CONSTRAINT `fk_brand_scope_creator_clicks_blocks` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='creator_clicks_comment_reports');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='creator_clicks_comment_reports' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='creator_clicks_comment_reports' AND constraint_name='fk_brand_scope_creator_clicks_comment_reports' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `creator_clicks_comment_reports` ADD CONSTRAINT `fk_brand_scope_creator_clicks_comment_reports` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='creator_clicks_comments');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='creator_clicks_comments' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='creator_clicks_comments' AND constraint_name='fk_brand_scope_creator_clicks_comments' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `creator_clicks_comments` ADD CONSTRAINT `fk_brand_scope_creator_clicks_comments` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='creator_clicks_follow_requests');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='creator_clicks_follow_requests' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='creator_clicks_follow_requests' AND constraint_name='fk_brand_scope_creator_clicks_follow_requests' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `creator_clicks_follow_requests` ADD CONSTRAINT `fk_brand_scope_creator_clicks_follow_requests` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='creator_clicks_follows');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='creator_clicks_follows' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='creator_clicks_follows' AND constraint_name='fk_brand_scope_creator_clicks_follows' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `creator_clicks_follows` ADD CONSTRAINT `fk_brand_scope_creator_clicks_follows` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='creator_clicks_media_cleanup');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='creator_clicks_media_cleanup' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='creator_clicks_media_cleanup' AND constraint_name='fk_brand_scope_creator_clicks_media_cleanup' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `creator_clicks_media_cleanup` ADD CONSTRAINT `fk_brand_scope_creator_clicks_media_cleanup` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='creator_clicks_mutes');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='creator_clicks_mutes' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='creator_clicks_mutes' AND constraint_name='fk_brand_scope_creator_clicks_mutes' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `creator_clicks_mutes` ADD CONSTRAINT `fk_brand_scope_creator_clicks_mutes` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='creator_clicks_post_views');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='creator_clicks_post_views' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='creator_clicks_post_views' AND constraint_name='fk_brand_scope_creator_clicks_post_views' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `creator_clicks_post_views` ADD CONSTRAINT `fk_brand_scope_creator_clicks_post_views` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='creator_clicks_posts');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='creator_clicks_posts' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='creator_clicks_posts' AND constraint_name='fk_brand_scope_creator_clicks_posts' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `creator_clicks_posts` ADD CONSTRAINT `fk_brand_scope_creator_clicks_posts` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='creator_clicks_profiles');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='creator_clicks_profiles' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='creator_clicks_profiles' AND constraint_name='fk_brand_scope_creator_clicks_profiles' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `creator_clicks_profiles` ADD CONSTRAINT `fk_brand_scope_creator_clicks_profiles` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='creator_clicks_reactions');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='creator_clicks_reactions' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='creator_clicks_reactions' AND constraint_name='fk_brand_scope_creator_clicks_reactions' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `creator_clicks_reactions` ADD CONSTRAINT `fk_brand_scope_creator_clicks_reactions` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='creator_clicks_reports');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='creator_clicks_reports' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='creator_clicks_reports' AND constraint_name='fk_brand_scope_creator_clicks_reports' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `creator_clicks_reports` ADD CONSTRAINT `fk_brand_scope_creator_clicks_reports` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='creator_clicks_safety_reports');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='creator_clicks_safety_reports' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='creator_clicks_safety_reports' AND constraint_name='fk_brand_scope_creator_clicks_safety_reports' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `creator_clicks_safety_reports` ADD CONSTRAINT `fk_brand_scope_creator_clicks_safety_reports` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='creator_clicks_saved_posts');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='creator_clicks_saved_posts' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='creator_clicks_saved_posts' AND constraint_name='fk_brand_scope_creator_clicks_saved_posts' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `creator_clicks_saved_posts` ADD CONSTRAINT `fk_brand_scope_creator_clicks_saved_posts` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='file_cleanup_queue');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='file_cleanup_queue' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='file_cleanup_queue' AND constraint_name='fk_brand_scope_file_cleanup_queue' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `file_cleanup_queue` ADD CONSTRAINT `fk_brand_scope_file_cleanup_queue` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='friend_requests');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='friend_requests' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='friend_requests' AND constraint_name='fk_brand_scope_friend_requests' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `friend_requests` ADD CONSTRAINT `fk_brand_scope_friend_requests` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='google_accounts');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='google_accounts' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='google_accounts' AND constraint_name='fk_brand_scope_google_accounts' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `google_accounts` ADD CONSTRAINT `fk_brand_scope_google_accounts` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='google_contacts');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='google_contacts' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='google_contacts' AND constraint_name='fk_brand_scope_google_contacts' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `google_contacts` ADD CONSTRAINT `fk_brand_scope_google_contacts` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='google_oauth_states');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='google_oauth_states' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='google_oauth_states' AND constraint_name='fk_brand_scope_google_oauth_states' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `google_oauth_states` ADD CONSTRAINT `fk_brand_scope_google_oauth_states` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='group_attachment_access');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='group_attachment_access' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='group_attachment_access' AND constraint_name='fk_brand_scope_group_attachment_access' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `group_attachment_access` ADD CONSTRAINT `fk_brand_scope_group_attachment_access` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='group_invites');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='group_invites' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='group_invites' AND constraint_name='fk_brand_scope_group_invites' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `group_invites` ADD CONSTRAINT `fk_brand_scope_group_invites` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='group_role_events');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='group_role_events' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='group_role_events' AND constraint_name='fk_brand_scope_group_role_events' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `group_role_events` ADD CONSTRAINT `fk_brand_scope_group_role_events` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='group_shortcuts');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='group_shortcuts' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='group_shortcuts' AND constraint_name='fk_brand_scope_group_shortcuts' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `group_shortcuts` ADD CONSTRAINT `fk_brand_scope_group_shortcuts` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='live_locations');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='live_locations' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='live_locations' AND constraint_name='fk_brand_scope_live_locations' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `live_locations` ADD CONSTRAINT `fk_brand_scope_live_locations` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_attachments');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='message_attachments' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_attachments' AND constraint_name='fk_brand_scope_message_attachments' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `message_attachments` ADD CONSTRAINT `fk_brand_scope_message_attachments` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_deletions');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='message_deletions' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_deletions' AND constraint_name='fk_brand_scope_message_deletions' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `message_deletions` ADD CONSTRAINT `fk_brand_scope_message_deletions` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_mentions');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='message_mentions' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_mentions' AND constraint_name='fk_brand_scope_message_mentions' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `message_mentions` ADD CONSTRAINT `fk_brand_scope_message_mentions` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_read_receipts');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='message_read_receipts' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_read_receipts' AND constraint_name='fk_brand_scope_message_read_receipts' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `message_read_receipts` ADD CONSTRAINT `fk_brand_scope_message_read_receipts` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_send_requests');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='message_send_requests' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_send_requests' AND constraint_name='fk_brand_scope_message_send_requests' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `message_send_requests` ADD CONSTRAINT `fk_brand_scope_message_send_requests` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='message_user_states');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='message_user_states' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='message_user_states' AND constraint_name='fk_brand_scope_message_user_states' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `message_user_states` ADD CONSTRAINT `fk_brand_scope_message_user_states` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='messages');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='messages' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='messages' AND constraint_name='fk_brand_scope_messages' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `messages` ADD CONSTRAINT `fk_brand_scope_messages` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='notification_delivery_queue');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='notification_delivery_queue' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='notification_delivery_queue' AND constraint_name='fk_brand_scope_notification_delivery_queue' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `notification_delivery_queue` ADD CONSTRAINT `fk_brand_scope_notification_delivery_queue` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='notification_devices');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='notification_devices' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='notification_devices' AND constraint_name='fk_brand_scope_notification_devices' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `notification_devices` ADD CONSTRAINT `fk_brand_scope_notification_devices` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='notification_history');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='notification_history' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='notification_history' AND constraint_name='fk_brand_scope_notification_history' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `notification_history` ADD CONSTRAINT `fk_brand_scope_notification_history` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='otp_challenges');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='otp_challenges' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='otp_challenges' AND constraint_name='fk_brand_scope_otp_challenges' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `otp_challenges` ADD CONSTRAINT `fk_brand_scope_otp_challenges` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='password_reset_tokens');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='password_reset_tokens' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='password_reset_tokens' AND constraint_name='fk_brand_scope_password_reset_tokens' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `password_reset_tokens` ADD CONSTRAINT `fk_brand_scope_password_reset_tokens` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='phone_contacts');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='phone_contacts' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='phone_contacts' AND constraint_name='fk_brand_scope_phone_contacts' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `phone_contacts` ADD CONSTRAINT `fk_brand_scope_phone_contacts` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='poll_options');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='poll_options' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='poll_options' AND constraint_name='fk_brand_scope_poll_options' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `poll_options` ADD CONSTRAINT `fk_brand_scope_poll_options` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='poll_votes');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='poll_votes' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='poll_votes' AND constraint_name='fk_brand_scope_poll_votes' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `poll_votes` ADD CONSTRAINT `fk_brand_scope_poll_votes` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='polls');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='polls' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='polls' AND constraint_name='fk_brand_scope_polls' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `polls` ADD CONSTRAINT `fk_brand_scope_polls` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='profile_visibility');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='profile_visibility' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='profile_visibility' AND constraint_name='fk_brand_scope_profile_visibility' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `profile_visibility` ADD CONSTRAINT `fk_brand_scope_profile_visibility` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='public_chat_hidden_users');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='public_chat_hidden_users' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='public_chat_hidden_users' AND constraint_name='fk_brand_scope_public_chat_hidden_users' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `public_chat_hidden_users` ADD CONSTRAINT `fk_brand_scope_public_chat_hidden_users` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='public_chat_reports');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='public_chat_reports' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='public_chat_reports' AND constraint_name='fk_brand_scope_public_chat_reports' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `public_chat_reports` ADD CONSTRAINT `fk_brand_scope_public_chat_reports` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='public_chat_restrictions');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='public_chat_restrictions' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='public_chat_restrictions' AND constraint_name='fk_brand_scope_public_chat_restrictions' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `public_chat_restrictions` ADD CONSTRAINT `fk_brand_scope_public_chat_restrictions` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='saved_messages');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='saved_messages' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='saved_messages' AND constraint_name='fk_brand_scope_saved_messages' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `saved_messages` ADD CONSTRAINT `fk_brand_scope_saved_messages` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='stories');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='stories' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='stories' AND constraint_name='fk_brand_scope_stories' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `stories` ADD CONSTRAINT `fk_brand_scope_stories` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='story_groups');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='story_groups' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='story_groups' AND constraint_name='fk_brand_scope_story_groups' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `story_groups` ADD CONSTRAINT `fk_brand_scope_story_groups` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='story_views');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='story_views' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='story_views' AND constraint_name='fk_brand_scope_story_views' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `story_views` ADD CONSTRAINT `fk_brand_scope_story_views` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='trusted_login_devices');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='trusted_login_devices' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='trusted_login_devices' AND constraint_name='fk_brand_scope_trusted_login_devices' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `trusted_login_devices` ADD CONSTRAINT `fk_brand_scope_trusted_login_devices` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='trusted_users');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='trusted_users' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='trusted_users' AND constraint_name='fk_brand_scope_trusted_users' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `trusted_users` ADD CONSTRAINT `fk_brand_scope_trusted_users` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_blocks');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='user_blocks' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_blocks' AND constraint_name='fk_brand_scope_user_blocks' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `user_blocks` ADD CONSTRAINT `fk_brand_scope_user_blocks` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_chat_backgrounds');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='user_chat_backgrounds' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_chat_backgrounds' AND constraint_name='fk_brand_scope_user_chat_backgrounds' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `user_chat_backgrounds` ADD CONSTRAINT `fk_brand_scope_user_chat_backgrounds` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_chat_preferences');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='user_chat_preferences' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_chat_preferences' AND constraint_name='fk_brand_scope_user_chat_preferences' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `user_chat_preferences` ADD CONSTRAINT `fk_brand_scope_user_chat_preferences` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_interests');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='user_interests' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_interests' AND constraint_name='fk_brand_scope_user_interests' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `user_interests` ADD CONSTRAINT `fk_brand_scope_user_interests` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_mfa_state');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='user_mfa_state' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_mfa_state' AND constraint_name='fk_brand_scope_user_mfa_state' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `user_mfa_state` ADD CONSTRAINT `fk_brand_scope_user_mfa_state` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_notification_preferences');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='user_notification_preferences' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_notification_preferences' AND constraint_name='fk_brand_scope_user_notification_preferences' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `user_notification_preferences` ADD CONSTRAINT `fk_brand_scope_user_notification_preferences` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_privacy_settings');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='user_privacy_settings' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_privacy_settings' AND constraint_name='fk_brand_scope_user_privacy_settings' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `user_privacy_settings` ADD CONSTRAINT `fk_brand_scope_user_privacy_settings` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_session_devices');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='user_session_devices' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_session_devices' AND constraint_name='fk_brand_scope_user_session_devices' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `user_session_devices` ADD CONSTRAINT `fk_brand_scope_user_session_devices` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_session_versions');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='user_session_versions' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_session_versions' AND constraint_name='fk_brand_scope_user_session_versions' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `user_session_versions` ADD CONSTRAINT `fk_brand_scope_user_session_versions` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_sessions');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='user_sessions' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_sessions' AND constraint_name='fk_brand_scope_user_sessions' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `user_sessions` ADD CONSTRAINT `fk_brand_scope_user_sessions` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;

SET @brand_fk_table=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_story_hidden_contacts');
SET @brand_fk_column=(SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='user_story_hidden_contacts' AND column_name='brand_id');
SET @brand_fk_exists=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_story_hidden_contacts' AND constraint_name='fk_brand_scope_user_story_hidden_contacts' AND constraint_type='FOREIGN KEY');
SET @brand_fk_sql=IF(@brand_fk_table=1 AND @brand_fk_column=1 AND @brand_fk_exists=0,'ALTER TABLE `user_story_hidden_contacts` ADD CONSTRAINT `fk_brand_scope_user_story_hidden_contacts` FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE brand_fk_stmt FROM @brand_fk_sql; EXECUTE brand_fk_stmt; DEALLOCATE PREPARE brand_fk_stmt;
