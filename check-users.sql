SELECT id, lookup_email, LEFT(data, 220) AS data_preview FROM mesa_records WHERE entity_type = 'User';
SELECT COUNT(*) AS total_users FROM mesa_records WHERE entity_type = 'User';
