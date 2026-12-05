-- Centralized AI media moderation audit records.
-- The PHP gateway also creates this table defensively for shared-hosting installs.
CREATE TABLE IF NOT EXISTS media_moderation_events (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    surface VARCHAR(40) NOT NULL,
    mime_type VARCHAR(120) NOT NULL,
    decision ENUM('approved','rejected','review','error') NOT NULL,
    confidence DECIMAL(7,5) NULL,
    frames_checked INT UNSIGNED NOT NULL DEFAULT 0,
    model VARCHAR(80) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_media_moderation_user_created (user_id, created_at),
    INDEX idx_media_moderation_decision_created (decision, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
