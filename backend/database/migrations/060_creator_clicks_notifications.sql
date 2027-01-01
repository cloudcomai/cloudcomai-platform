-- Creator Clicks-only persisted notification ledger. All rows and relationships are brand-scoped.
CREATE TABLE creator_clicks_notifications (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    brand_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
    recipient_id BIGINT UNSIGNED NOT NULL,
    actor_id BIGINT UNSIGNED NOT NULL,
    event_type VARCHAR(32) NOT NULL,
    post_id BIGINT UNSIGNED NULL,
    comment_id BIGINT UNSIGNED NULL,
    dedupe_key VARCHAR(190) NOT NULL,
    read_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_creator_clicks_notifications_brand_dedupe (brand_id, dedupe_key),
    KEY idx_cc_notifications_brand_recipient_unread (brand_id, recipient_id, read_at, id),
    KEY idx_cc_notifications_brand_recipient_created (brand_id, recipient_id, created_at, id),
    KEY idx_cc_notifications_brand_actor (brand_id, actor_id, created_at),
    CONSTRAINT fk_cc_notifications_brand FOREIGN KEY (brand_id) REFERENCES brands(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    CONSTRAINT fk_cc_notifications_recipient FOREIGN KEY (brand_id, recipient_id) REFERENCES users(brand_id, id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    CONSTRAINT fk_cc_notifications_actor FOREIGN KEY (brand_id, actor_id) REFERENCES users(brand_id, id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
