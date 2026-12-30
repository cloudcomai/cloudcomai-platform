-- TextTora activation is approved after the shared schema and brand-isolation migrations.
-- This is safe to apply repeatedly to an existing shared database.
UPDATE brands
SET enabled = 1
WHERE id = 2 AND brand_key = 'texttora';
