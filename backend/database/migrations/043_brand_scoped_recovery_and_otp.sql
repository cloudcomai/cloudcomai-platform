-- Brand-scope OTP challenges and password recovery tokens (D-MB-02).
-- Existing records are CloudComAI records because all legacy users are brand 1.
SET @otp_brand_column = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='otp_challenges' AND column_name='brand_id');
SET @otp_brand_sql = IF(@otp_brand_column=0,'ALTER TABLE otp_challenges ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 AFTER id','SELECT 1');
PREPARE brand_stmt FROM @otp_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @otp_brand_index = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='otp_challenges' AND index_name='idx_otp_challenges_brand_user_purpose');
SET @otp_index_sql = IF(@otp_brand_index=0,'ALTER TABLE otp_challenges ADD INDEX idx_otp_challenges_brand_user_purpose (brand_id,user_id,purpose,created_at)','SELECT 1');
PREPARE brand_stmt FROM @otp_index_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;

SET @reset_brand_column = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='password_reset_tokens' AND column_name='brand_id');
SET @reset_brand_sql = IF(@reset_brand_column=0,'ALTER TABLE password_reset_tokens ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 AFTER id','SELECT 1');
PREPARE brand_stmt FROM @reset_brand_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
SET @reset_brand_index = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='password_reset_tokens' AND index_name='idx_password_reset_brand_user');
SET @reset_index_sql = IF(@reset_brand_index=0,'ALTER TABLE password_reset_tokens ADD INDEX idx_password_reset_brand_user (brand_id,user_id,used_at)','SELECT 1');
PREPARE brand_stmt FROM @reset_index_sql; EXECUTE brand_stmt; DEALLOCATE PREPARE brand_stmt;
