CREATE TABLE IF NOT EXISTS mesa_mfa_pending (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_mfa_pending_user (user_id),
  KEY idx_mfa_pending_expiry (expires_at),
  CONSTRAINT fk_mfa_pending_user FOREIGN KEY (user_id) REFERENCES mesa_records (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;