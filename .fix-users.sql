-- Corrige os emails placeholder no banco para emails reais
UPDATE mesa_records
SET data = JSON_SET(data, '$.email', 'admin@mesaos.local'),
    lookup_email = 'admin@mesaos.local'
WHERE entity_type = 'User'
  AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.role')) = 'admin';

UPDATE mesa_records
SET data = JSON_SET(data, '$.email', 'demo@mesaos.local'),
    lookup_email = 'demo@mesaos.local'
WHERE entity_type = 'User'
  AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.staff_role')) = 'CLIENT_OWNER';

-- Verifica o resultado
SELECT id,
       JSON_UNQUOTE(JSON_EXTRACT(data,'$.email'))      AS email,
       JSON_UNQUOTE(JSON_EXTRACT(data,'$.role'))       AS role,
       JSON_UNQUOTE(JSON_EXTRACT(data,'$.staff_role')) AS staff_role,
       CHAR_LENGTH(JSON_UNQUOTE(JSON_EXTRACT(data,'$.password_hash'))) AS hash_len
FROM mesa_records
WHERE entity_type = 'User';