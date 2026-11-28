SELECT id,
       JSON_UNQUOTE(JSON_EXTRACT(data,'$.email'))      AS email,
       JSON_UNQUOTE(JSON_EXTRACT(data,'$.role'))       AS role,
       JSON_UNQUOTE(JSON_EXTRACT(data,'$.staff_role')) AS staff_role,
       CHAR_LENGTH(JSON_UNQUOTE(JSON_EXTRACT(data,'$.password_hash'))) AS hash_len
FROM mesa_records
WHERE entity_type = 'User';

SELECT COUNT(*) AS total_records FROM mesa_records;
