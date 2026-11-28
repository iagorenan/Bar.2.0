-- Very simple check: count rows where email is NOT the placeholder
SELECT COUNT(*) AS non_placeholder_admins
FROM mesa_records
WHERE entity_type = 'User'
  AND JSON_UNQUOTE(JSON_EXTRACT(data,'$.role')) = 'admin'
  AND JSON_UNQUOTE(JSON_EXTRACT(data,'$.email')) NOT LIKE '%[EMAIL_REDACTED]%';
