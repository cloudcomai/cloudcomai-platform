-- Creator Clicks private inbox. This schema is independent of Chats and Moments.
CREATE TABLE IF NOT EXISTS creator_clicks_message_threads (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_one_id BIGINT UNSIGNED NOT NULL,
    user_two_id BIGINT UNSIGNED NOT NULL,
    last_message_id BIGINT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_cc_message_thread_pair (user_one_id, user_two_id),
    KEY idx_cc_message_threads_user_one (user_one_id, updated_at, id),
    KEY idx_cc_message_threads_user_two (user_two_id, updated_at, id),
    CONSTRAINT fk_cc_message_thread_user_one FOREIGN KEY (user_one_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_cc_message_thread_user_two FOREIGN KEY (user_two_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT chk_cc_message_thread_order CHECK (user_one_id < user_two_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS creator_clicks_messages (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    thread_id BIGINT UNSIGNED NOT NULL,
    sender_id BIGINT UNSIGNED NOT NULL,
    body VARCHAR(2000) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at DATETIME NULL,
    PRIMARY KEY (id),
    KEY idx_cc_messages_thread_id (thread_id, id),
    KEY idx_cc_messages_unread (thread_id, sender_id, read_at, id),
    CONSTRAINT fk_cc_message_thread FOREIGN KEY (thread_id) REFERENCES creator_clicks_message_threads(id) ON DELETE CASCADE,
    CONSTRAINT fk_cc_message_sender FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
