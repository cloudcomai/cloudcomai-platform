-- Enforce same-brand ownership for identity, session, and notification relationships.
-- Registry FKs validate the brand itself; these composite FKs ensure related
-- users, devices, sessions, and notifications share that same brand.
-- Existing orphaned or cross-brand relationships intentionally fail this migration
-- rather than being silently reassigned or deleted.

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_sessions');
SET @i=(SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='user_sessions' AND index_name='uq_bscope_sessions_brand_id');
SET @s=IF(@t=1 AND @i=0,'ALTER TABLE `user_sessions` ADD UNIQUE KEY uq_bscope_sessions_brand_id (brand_id,id)','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='notification_devices');
SET @i=(SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='notification_devices' AND index_name='uq_bscope_notification_devices_brand_id');
SET @s=IF(@t=1 AND @i=0,'ALTER TABLE `notification_devices` ADD UNIQUE KEY uq_bscope_notification_devices_brand_id (brand_id,id)','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='notification_history');
SET @i=(SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='notification_history' AND index_name='uq_bscope_notification_history_brand_id');
SET @s=IF(@t=1 AND @i=0,'ALTER TABLE `notification_history` ADD UNIQUE KEY uq_bscope_notification_history_brand_id (brand_id,id)','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='otp_challenges');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='otp_challenges' AND constraint_name='fk_bscope_otp_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `otp_challenges` ADD CONSTRAINT `fk_bscope_otp_user` FOREIGN KEY (brand_id,user_id) REFERENCES users (brand_id,id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='password_reset_tokens');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='password_reset_tokens' AND constraint_name='fk_bscope_password_reset_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `password_reset_tokens` ADD CONSTRAINT `fk_bscope_password_reset_user` FOREIGN KEY (brand_id,user_id) REFERENCES users (brand_id,id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='trusted_login_devices');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='trusted_login_devices' AND constraint_name='fk_bscope_trusted_device_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `trusted_login_devices` ADD CONSTRAINT `fk_bscope_trusted_device_user` FOREIGN KEY (brand_id,user_id) REFERENCES users (brand_id,id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_sessions');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_sessions' AND constraint_name='fk_bscope_session_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `user_sessions` ADD CONSTRAINT `fk_bscope_session_user` FOREIGN KEY (brand_id,user_id) REFERENCES users (brand_id,id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='notification_devices');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='notification_devices' AND constraint_name='fk_bscope_notification_device_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `notification_devices` ADD CONSTRAINT `fk_bscope_notification_device_user` FOREIGN KEY (brand_id,user_id) REFERENCES users (brand_id,id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='notification_history');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='notification_history' AND constraint_name='fk_bscope_notification_history_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `notification_history` ADD CONSTRAINT `fk_bscope_notification_history_user` FOREIGN KEY (brand_id,user_id) REFERENCES users (brand_id,id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_notification_preferences');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='users');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_notification_preferences' AND constraint_name='fk_bscope_notification_preferences_user' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `user_notification_preferences` ADD CONSTRAINT `fk_bscope_notification_preferences_user` FOREIGN KEY (brand_id,user_id) REFERENCES users (brand_id,id) ON UPDATE RESTRICT ON DELETE RESTRICT','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='notification_delivery_queue');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='notification_history');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='notification_delivery_queue' AND constraint_name='fk_bscope_delivery_notification' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `notification_delivery_queue` ADD CONSTRAINT `fk_bscope_delivery_notification` FOREIGN KEY (brand_id,notification_id) REFERENCES notification_history (brand_id,id) ON UPDATE RESTRICT ON DELETE CASCADE','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='notification_delivery_queue');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='notification_devices');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='notification_delivery_queue' AND constraint_name='fk_bscope_delivery_device' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `notification_delivery_queue` ADD CONSTRAINT `fk_bscope_delivery_device` FOREIGN KEY (brand_id,device_id) REFERENCES notification_devices (brand_id,id) ON UPDATE RESTRICT ON DELETE CASCADE','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_session_devices');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='notification_devices');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_session_devices' AND constraint_name='fk_bscope_session_device_device' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `user_session_devices` ADD CONSTRAINT `fk_bscope_session_device_device` FOREIGN KEY (brand_id,device_id) REFERENCES notification_devices (brand_id,id) ON UPDATE RESTRICT ON DELETE CASCADE','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;

SET @t=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_session_devices');
SET @p=(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='user_sessions');
SET @f=(SELECT COUNT(*) FROM information_schema.table_constraints WHERE table_schema=DATABASE() AND table_name='user_session_devices' AND constraint_name='fk_bscope_session_device_session' AND constraint_type='FOREIGN KEY');
SET @s=IF(@t=1 AND @p=1 AND @f=0,'ALTER TABLE `user_session_devices` ADD CONSTRAINT `fk_bscope_session_device_session` FOREIGN KEY (brand_id,session_id) REFERENCES user_sessions (brand_id,id) ON UPDATE RESTRICT ON DELETE CASCADE','SELECT 1');
PREPARE bscope_stmt FROM @s; EXECUTE bscope_stmt; DEALLOCATE PREPARE bscope_stmt;
