CREATE TABLE IF NOT EXISTS mesa_saas_finance_events (
  id CHAR(36) NOT NULL,
  event_type VARCHAR(80) NOT NULL,
  external_id VARCHAR(160) NOT NULL,
  organization_id CHAR(36) NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'received',
  payload_hash CHAR(64) NOT NULL,
  processed_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_saas_finance_external_event (event_type, external_id),
  KEY idx_saas_finance_org_created (organization_id, created_at),
  KEY idx_saas_finance_status (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mesa_saas_finance_locks (
  lock_key VARCHAR(160) NOT NULL,
  locked_until DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (lock_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
