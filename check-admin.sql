SELECT 
  JSON_UNQUOTE(JSON_EXTRACT(data,'$.email')) AS email,
  JSON_UNQUOTE(JSON_EXTRACT(data,'$.lookup_email')) AS lookup_email,
  JSON_UNQUOTE(JSON_EXTRACT(data,'$.password_hash')) AS password_hash,
  JSON_UNQUOTE(JSON_EXTRACT(data,'$.staff_role')) AS staff_role
FROM mesa_records
WHERE entity_type = 'User' AND JSON_UNQUOTE(JSON_EXTRACT(data,'$.role')) = 'admin';SELECT 
  JSON_UNQUOTE(JSON_EXTRACT(data,'$.email')) AS email,
  JSON_UNQUOTE(JSON_EXTRACT(data,'$.lookup_email')) AS lookup_email,
  JSON_UNQUOTE(JSON_EXTRACT(data,'$.password_hash')) AS password_hash,
  JSON_UNQUOTE(JSON_EXTRACT(data,'$.role')) AS role
FROM mesa_records
WHERE entity_type = 'User' AND JSON_UNQUOTE(JSON_EXTRACT(data,'$.role')) = 'admin';