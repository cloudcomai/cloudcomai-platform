-- Multi-brand identity foundation (D-MB-02).
-- Existing rows are backfilled to CloudComAI. TextTora is enabled after the
-- brand-scoped schema and isolation checks are applied by the release migrations.
CREATE TABLE IF NOT EXISTS brands (
    id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    brand_key VARCHAR(40) NOT NULL,
    display_name VARCHAR(100) NOT NULL,
    enabled TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_brands_key (brand_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO brands (id, brand_key, display_name, enabled)
VALUES
    (1, 'cloudcomai', 'CloudComAI', 1),
    (2, 'texttora', 'TextTora', 1)
ON DUPLICATE KEY UPDATE
    brand_key = VALUES(brand_key),
    display_name = VALUES(display_name);

-- Make this migration safe for fresh-install schemas and partially prepared
-- databases. The legacy index names differ between the original schema and
-- the consolidated fresh-install schema.
SET @brand_column_exists = (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'brand_id'
);
SET @brand_sql = IF(@brand_column_exists = 0,
    'ALTER TABLE users ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 AFTER id',
    'SELECT 1');
PREPARE brand_stmt FROM @brand_sql;
EXECUTE brand_stmt;
DEALLOCATE PREPARE brand_stmt;

SET @drop_user_id = IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='users' AND index_name='uq_users_user_id') > 0,
    'ALTER TABLE users DROP INDEX uq_users_user_id',
    IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='users' AND index_name='user_id') > 0,
       'ALTER TABLE users DROP INDEX user_id', 'SELECT 1'));
PREPARE brand_stmt FROM @drop_user_id;
EXECUTE brand_stmt;
DEALLOCATE PREPARE brand_stmt;

SET @drop_email = IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='users' AND index_name='uq_users_email') > 0,
    'ALTER TABLE users DROP INDEX uq_users_email',
    IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='users' AND index_name='email') > 0,
       'ALTER TABLE users DROP INDEX email', 'SELECT 1'));
PREPARE brand_stmt FROM @drop_email;
EXECUTE brand_stmt;
DEALLOCATE PREPARE brand_stmt;

SET @drop_mobile = IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='users' AND index_name='uq_users_mobile') > 0,
    'ALTER TABLE users DROP INDEX uq_users_mobile',
    IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='users' AND index_name='mobile') > 0,
       'ALTER TABLE users DROP INDEX mobile', 'SELECT 1'));
PREPARE brand_stmt FROM @drop_mobile;
EXECUTE brand_stmt;
DEALLOCATE PREPARE brand_stmt;

SET @add_brand_index = IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='users' AND index_name='idx_users_brand_id') = 0,
    'ALTER TABLE users ADD KEY idx_users_brand_id (brand_id)', 'SELECT 1');
PREPARE brand_stmt FROM @add_brand_index;
EXECUTE brand_stmt;
DEALLOCATE PREPARE brand_stmt;

SET @add_user_id_index = IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='users' AND index_name='uq_users_brand_user_id') = 0,
    'ALTER TABLE users ADD UNIQUE KEY uq_users_brand_user_id (brand_id, user_id)', 'SELECT 1');
PREPARE brand_stmt FROM @add_user_id_index;
EXECUTE brand_stmt;
DEALLOCATE PREPARE brand_stmt;

SET @add_email_index = IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='users' AND index_name='uq_users_brand_email') = 0,
    'ALTER TABLE users ADD UNIQUE KEY uq_users_brand_email (brand_id, email)', 'SELECT 1');
PREPARE brand_stmt FROM @add_email_index;
EXECUTE brand_stmt;
DEALLOCATE PREPARE brand_stmt;

SET @add_mobile_index = IF((SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='users' AND index_name='uq_users_brand_mobile') = 0,
    'ALTER TABLE users ADD UNIQUE KEY uq_users_brand_mobile (brand_id, mobile)', 'SELECT 1');
PREPARE brand_stmt FROM @add_mobile_index;
EXECUTE brand_stmt;
DEALLOCATE PREPARE brand_stmt;

SET @brand_fk_exists = (
    SELECT COUNT(*) FROM information_schema.table_constraints
    WHERE constraint_schema=DATABASE() AND table_name='users'
      AND constraint_name='fk_users_brand' AND constraint_type='FOREIGN KEY'
);
SET @add_brand_fk = IF(@brand_fk_exists = 0,
    'ALTER TABLE users ADD CONSTRAINT fk_users_brand FOREIGN KEY (brand_id) REFERENCES brands(id)',
    'SELECT 1');
PREPARE brand_stmt FROM @add_brand_fk;
EXECUTE brand_stmt;
DEALLOCATE PREPARE brand_stmt;

-- Existing rows receive brand_id=1. Follow-up migrations 043-056 apply the
-- remaining brand-owned table and relationship scopes. Migration 057 enables
-- TextTora in an existing database after those migrations have been applied.
