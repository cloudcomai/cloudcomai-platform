-- Multi-brand identity foundation (D-MB-02).
-- Safe first slice: only identity rows are brand-scoped here. TextTora remains
-- disabled until every customer-data table and workflow has equivalent isolation.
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
    (2, 'texttora', 'TextTora', 0)
ON DUPLICATE KEY UPDATE
    brand_key = VALUES(brand_key),
    display_name = VALUES(display_name);

ALTER TABLE users
    ADD COLUMN brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1 AFTER id;

ALTER TABLE users
    DROP INDEX user_id,
    DROP INDEX email,
    DROP INDEX mobile,
    ADD KEY idx_users_brand_id (brand_id),
    ADD UNIQUE KEY uq_users_brand_user_id (brand_id, user_id),
    ADD UNIQUE KEY uq_users_brand_email (brand_id, email),
    ADD UNIQUE KEY uq_users_brand_mobile (brand_id, mobile),
    ADD CONSTRAINT fk_users_brand FOREIGN KEY (brand_id) REFERENCES brands(id);

-- Existing rows are assigned to CloudComAI by the DEFAULT 1 backfill.
-- Do not enable TextTora until the remaining user-owned tables, tokens,
-- sessions, jobs, files, caches, search, exports and admin queries are scoped.
