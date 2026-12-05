CREATE TABLE IF NOT EXISTS mesa_records (
  id CHAR(36) NOT NULL,
  entity_type VARCHAR(48) NOT NULL,
  organization_id CHAR(36) NULL,
  establishment_id CHAR(36) NULL,
  lookup_email VARCHAR(254) NULL,
  lookup_slug VARCHAR(160) NULL,
  user_email VARCHAR(254) GENERATED ALWAYS AS (CASE WHEN entity_type = 'User' THEN lookup_email ELSE NULL END) STORED,
  establishment_slug VARCHAR(160) GENERATED ALWAYS AS (CASE WHEN entity_type = 'Establishment' THEN lookup_slug ELSE NULL END) STORED,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  data JSON NOT NULL,
  PRIMARY KEY (id),
  KEY idx_entity_created (entity_type, created_at),
  KEY idx_entity_org (entity_type, organization_id),
  KEY idx_entity_establishment (entity_type, establishment_id),
  KEY idx_entity_email (entity_type, lookup_email),
  KEY idx_entity_slug (entity_type, lookup_slug),
  UNIQUE KEY uq_user_email (user_email),
  UNIQUE KEY uq_establishment_slug (establishment_slug),
  KEY idx_finance_saas_org_created (entity_type, organization_id, created_at),
  KEY idx_finance_saas_status (entity_type, lookup_slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mesa_sessions (
  token_hash CHAR(64) NOT NULL,
  user_id CHAR(36) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (token_hash),
  KEY idx_sessions_user (user_id),
  KEY idx_sessions_expiry (expires_at),
  CONSTRAINT fk_session_user FOREIGN KEY (user_id) REFERENCES mesa_records (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS mesa_password_resets (
  token_hash CHAR(64) NOT NULL,
  user_id CHAR(36) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  used_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (token_hash),
  KEY idx_password_resets_user (user_id),
  KEY idx_password_resets_expiry (expires_at),
  CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES mesa_records (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- As consultas de integrações usam os índices gerais de entidade/tenant acima.
