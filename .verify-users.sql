SELECT
  SUM(JSON_UNQUOTE(JSON_EXTRACT(data,'$.email')) = 'admin@mesaos.local') AS ok_admin,
  SUM(JSON_UNQUOTE(JSON_EXTRACT(data,'$.role'))  = 'admin' AND lookup_email = 'admin@mesaos.local') AS ok_admin_lookup,
  SUM(JSON_UNQUOTE(JSON_EXTRACT(data,'$.staff_role')) = 'CLIENT_OWNER' AND lookup_email = 'demo@mesaos.local') AS ok_demo_lookup,
  SUM(lookup_email LIKE '%[EMAIL_REDACTED]%') AS ainda_placeholder
FROM mesa_records
WHERE entity_type = 'User';
