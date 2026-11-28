-- Fix admin email in database (data JSON + lookup_email index)
-- Simplest robust approach: clear the old placeholder lookup_email first,
-- then update both the index and the JSON in a single pass.

UPDATE mesa_records
SET lookup_email = CONCAT('__tmplocal_', id),
    data = JSON_SET(data, '$.email', 'admin@mesaos.local')
WHERE entity_type = 'User'
  AND lookup_email LIKE '[EMAIL_REDACTED]%'
  AND JSON_UNQUOTE(JSON_EXTRACT(data,'$.role')) = 'admin';

UPDATE mesa_records
SET lookup_email = 'admin@mesaos.local'
WHERE entity_type = 'User'
  AND lookup_email LIKE '__tmplocal_%'
  AND JSON_UNQUOTE(JSON_EXTRACT(data,'$.role')) = 'admin';