CREATE TABLE IF NOT EXISTS mesa_audit_logs (
  id CHAR(36) NOT NULL PRIMARY KEY,
  organization_id CHAR(36) NULL,
  establishment_id CHAR(36) NULL,
  actor_id CHAR(36) NULL,
  actor_email VARCHAR(254) NULL,
  action VARCHAR(64) NOT NULL,
  resource_type VARCHAR(64) NOT NULL,
  resource_id CHAR(36) NULL,
  metadata JSON NULL,
  ip_address VARCHAR(45) NULL,
  user_agent TEXT NULL,
  created_at DATETIME(3) NOT NULL,
  KEY idx_audit_org_created (organization_id, created_at),
  KEY idx_audit_est_created (establishment_id, created_at),
  KEY idx_audit_actor_created (actor_id, created_at),
  KEY idx_audit_action_created (action, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;