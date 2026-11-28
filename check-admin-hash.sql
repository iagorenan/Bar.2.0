SELECT id, lookup_email, JSON_UNQUOTE(JSON_EXTRACT(data, '$.password_hash')) AS password_hash FROM mesa_records WHERE entity_type = 'User';
