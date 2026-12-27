-- Phase 5: additive private one-to-one calling backend tables.
-- This migration is intentionally NOT executed by CI or production deployment.
-- Apply only after a verified production backup and explicit deployment approval.

CREATE TABLE IF NOT EXISTS private_call_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  chat_id BIGINT UNSIGNED NOT NULL,
  caller_id BIGINT UNSIGNED NOT NULL,
  recipient_id BIGINT UNSIGNED NOT NULL,
  call_type ENUM('audio','video') NOT NULL,
  status ENUM('ringing','accepted','declined','missed','ended','failed') NOT NULL DEFAULT 'ringing',
  idempotency_key_hash CHAR(64) NOT NULL,
  request_hash CHAR(64) NOT NULL,
  event_seq BIGINT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  accepted_at DATETIME NULL,
  ended_at DATETIME NULL,
  expires_at DATETIME NOT NULL,
  duration_seconds INT UNSIGNED NULL,
  end_reason VARCHAR(32) NULL,
  UNIQUE KEY uq_private_call_idempotency (caller_id,idempotency_key_hash),
  INDEX idx_private_call_recipient_incoming (recipient_id,status,expires_at,id),
  INDEX idx_private_call_caller_active (caller_id,status,expires_at),
  INDEX idx_private_call_chat_created (chat_id,created_at),
  INDEX idx_private_call_expiry (status,expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS private_call_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  call_id BIGINT UNSIGNED NOT NULL,
  sender_id BIGINT UNSIGNED NOT NULL,
  sequence_no BIGINT UNSIGNED NOT NULL,
  event_type ENUM('offer','answer','ice_candidate') NOT NULL,
  payload_json JSON NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_private_call_event_sequence (call_id,sequence_no),
  INDEX idx_private_call_events_recipient_poll (call_id,sequence_no),
  INDEX idx_private_call_events_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
