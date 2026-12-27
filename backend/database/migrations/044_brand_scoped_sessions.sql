-- Brand-scope authenticated sessions and remembered-device records.
-- Existing records belong to CloudComAI and are backfilled to brand 1.
SET @trusted_brand_column = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='trusted_login_devices' AND column_name='brand_id');
SET @trusted_brand_sql = IF(@trusted_brand_column=0,'ALTER TABLE trusted_login_devices ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 AFTER id','SELECT 1');
PREPARE brand_stmt FROM @trusted_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @trusted_brand_index = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='trusted_login_devices' AND index_name='idx_trusted_login_devices_brand_user');
SET @trusted_index_sql = IF(@trusted_brand_index=0,'ALTER TABLE trusted_login_devices ADD INDEX idx_trusted_login_devices_brand_user (brand_id,user_id,revoked_at,last_used_at)','SELECT 1');
PREPARE brand_stmt FROM @trusted_index_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;

SET @sessions_brand_column = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='user_sessions' AND column_name='brand_id');
SET @sessions_brand_sql = IF(@sessions_brand_column=0,'ALTER TABLE user_sessions ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 AFTER token_hash','SELECT 1');
PREPARE brand_stmt FROM @sessions_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @sessions_brand_index = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='user_sessions' AND index_name='idx_user_sessions_brand_active');
SET @sessions_index_sql = IF(@sessions_brand_index=0,'ALTER TABLE user_sessions ADD INDEX idx_user_sessions_brand_active (brand_id,user_id,revoked_at,expires_at)','SELECT 1');
PREPARE brand_stmt FROM @sessions_index_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
