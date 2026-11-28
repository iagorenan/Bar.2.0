SELECT id,
       JSON_UNQUOTE(JSON_EXTRACT(data,'$.email')) AS email,
       lookup_email,
       CHAR_LENGTH(JSON_UNQUOTE(JSON_EXTRACT(data,'$.password_hash'))) AS hash_len
FROM mesa_records
WHERE entity_type = 'User' AND JSON_UNQUOTE(JSON_EXTRACT(data,'$.role')) = 'admin';