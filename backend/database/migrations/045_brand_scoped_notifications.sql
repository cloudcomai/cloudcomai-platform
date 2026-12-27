-- Brand-scope notification registrations, inbox history, delivery queue and preferences.
-- Existing records belong to CloudComAI and are backfilled to brand 1.
SET @devices_brand_column = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='notification_devices' AND column_name='brand_id');
SET @devices_brand_sql = IF(@devices_brand_column=0,'ALTER TABLE notification_devices ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 AFTER id','SELECT 1');
PREPARE brand_stmt FROM @devices_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @devices_token_index = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='notification_devices' AND index_name='uq_notification_device_token');
SET @drop_devices_token_sql = IF(@devices_token_index>0,'ALTER TABLE notification_devices DROP INDEX uq_notification_device_token','SELECT 1');
PREPARE brand_stmt FROM @drop_devices_token_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @devices_brand_unique = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='notification_devices' AND index_name='uq_notification_device_brand_token');
SET @devices_brand_unique_sql = IF(@devices_brand_unique=0,'ALTER TABLE notification_devices ADD UNIQUE KEY uq_notification_device_brand_token (brand_id,token)','SELECT 1');
PREPARE brand_stmt FROM @devices_brand_unique_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @devices_brand_index = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='notification_devices' AND index_name='idx_notification_devices_brand_user');
SET @devices_brand_index_sql = IF(@devices_brand_index=0,'ALTER TABLE notification_devices ADD INDEX idx_notification_devices_brand_user (brand_id,user_id,revoked_at)','SELECT 1');
PREPARE brand_stmt FROM @devices_brand_index_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;

SET @history_brand_column = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='notification_history' AND column_name='brand_id');
SET @history_brand_sql = IF(@history_brand_column=0,'ALTER TABLE notification_history ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 AFTER id','SELECT 1');
PREPARE brand_stmt FROM @history_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @history_brand_cursor = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='notification_history' AND index_name='idx_notification_history_brand_cursor');
SET @history_cursor_sql = IF(@history_brand_cursor=0,'ALTER TABLE notification_history ADD INDEX idx_notification_history_brand_cursor (brand_id,user_id,id)','SELECT 1');
PREPARE brand_stmt FROM @history_cursor_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @history_brand_unread = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='notification_history' AND index_name='idx_notification_history_brand_unread');
SET @history_unread_sql = IF(@history_brand_unread=0,'ALTER TABLE notification_history ADD INDEX idx_notification_history_brand_unread (brand_id,user_id,read_at,id)','SELECT 1');
PREPARE brand_stmt FROM @history_unread_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;

SET @queue_brand_column = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='notification_delivery_queue' AND column_name='brand_id');
SET @queue_brand_sql = IF(@queue_brand_column=0,'ALTER TABLE notification_delivery_queue ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 AFTER id','SELECT 1');
PREPARE brand_stmt FROM @queue_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @queue_brand_index = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='notification_delivery_queue' AND index_name='idx_notification_delivery_brand_pending');
SET @queue_brand_index_sql = IF(@queue_brand_index=0,'ALTER TABLE notification_delivery_queue ADD INDEX idx_notification_delivery_brand_pending (brand_id,status,available_at,id)','SELECT 1');
PREPARE brand_stmt FROM @queue_brand_index_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;

SET @prefs_brand_column = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='user_notification_preferences' AND column_name='brand_id');
SET @prefs_brand_sql = IF(@prefs_brand_column=0,'ALTER TABLE user_notification_preferences ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 FIRST','SELECT 1');
PREPARE brand_stmt FROM @prefs_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @prefs_pk_brand = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='user_notification_preferences' AND index_name='PRIMARY' AND column_name='brand_id');
SET @prefs_pk_sql = IF(@prefs_pk_brand=0,'ALTER TABLE user_notification_preferences DROP PRIMARY KEY, ADD PRIMARY KEY (brand_id,user_id)','SELECT 1');
PREPARE brand_stmt FROM @prefs_pk_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
