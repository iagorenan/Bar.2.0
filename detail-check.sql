SELECT id,
       data,
       lookup_email,
       DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created_date
FROM mesa_records
WHERE entity_type = 'User' AND JSON_UNQUOTE(JSON_EXTRACT(data,'$.role')) = 'admin';