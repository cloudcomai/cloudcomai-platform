-- Creator Clicks safety controls. Additive and isolated from Chat and Moments.
CREATE TABLE IF NOT EXISTS creator_clicks_blocks (
    blocker_id BIGINT UNSIGNED NOT NULL,
    blocked_id BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (blocker_id, blocked_id),
    KEY idx_creator_clicks_blocks_blocked (blocked_id, blocker_id),
    CONSTRAINT chk_creator_clicks_block_no_self CHECK (blocker_id <> blocked_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS creator_clicks_mutes (
    user_id BIGINT UNSIGNED NOT NULL,
    creator_id BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, creator_id),
    KEY idx_creator_clicks_mutes_creator (creator_id, user_id),
    CONSTRAINT chk_creator_clicks_mute_no_self CHECK (user_id <> creator_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS creator_clicks_safety_reports (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    reporter_id BIGINT UNSIGNED NOT NULL,
    creator_id BIGINT UNSIGNED NOT NULL,
    target_type ENUM('creator','post') NOT NULL,
    target_id BIGINT UNSIGNED NOT NULL,
    reason ENUM('spam','harassment','hate','impersonation','nudity','violence','scam','other') NOT NULL,
    details VARCHAR(1000) NULL,
    status ENUM('pending','reviewing','actioned','dismissed') NOT NULL DEFAULT 'pending',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at DATETIME NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_creator_clicks_safety_report (reporter_id,target_type,target_id),
    KEY idx_creator_clicks_safety_reports_queue (status,created_at),
    KEY idx_creator_clicks_safety_reports_creator (creator_id,status,created_at),
    CONSTRAINT chk_creator_clicks_report_no_self CHECK (reporter_id <> creator_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
