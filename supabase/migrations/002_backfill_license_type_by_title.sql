-- Migration: Backfill license_type from exam titles
-- Date: 2026-05-27
-- Description:
--   Repairs exams/questions uploaded before the admin panel supported license_type.
--   Run after 001_add_license_type.sql.

-- Preview current distribution before applying:
SELECT 'before_exams' AS table_name, license_type::text, COUNT(*)
FROM exams
GROUP BY license_type
ORDER BY license_type;

-- Detect title from strongest/most specific title names first.
WITH inferred AS (
  SELECT
    id,
    CASE
      WHEN normalized_title ~ 'capitan( de)? yate|(^|[^a-z0-9])cy([^a-z0-9]|$)' THEN 'CY'::license_type
      WHEN normalized_title ~ 'patron( de)? yate|(^|[^a-z0-9])py([^a-z0-9]|$)' THEN 'PY'::license_type
      WHEN normalized_title ~ 'patron( de)? navegacion basica|(^|[^a-z0-9])pnb([^a-z0-9]|$)' THEN 'PNB'::license_type
      WHEN normalized_title ~ '(^|[^a-z0-9])per([^a-z0-9]|$)|embarcaciones? de recreo' THEN 'PER'::license_type
      ELSE license_type
    END AS inferred_license_type
  FROM (
    SELECT
      id,
      license_type,
      lower(translate(title, 'áéíóúüÁÉÍÓÚÜñÑ', 'aeiouuAEIOUUnN')) AS normalized_title
    FROM exams
  ) normalized
)
UPDATE exams e
SET license_type = i.inferred_license_type
FROM inferred i
WHERE e.id = i.id
  AND e.license_type IS DISTINCT FROM i.inferred_license_type;

-- Keep questions aligned with the exam they belong to.
UPDATE questions q
SET license_type = e.license_type
FROM exams e
WHERE q.exam_id = e.id
  AND q.license_type IS DISTINCT FROM e.license_type;

-- Preview distribution after applying:
SELECT 'after_exams' AS table_name, license_type::text, COUNT(*)
FROM exams
GROUP BY license_type
UNION ALL
SELECT 'after_questions', license_type::text, COUNT(*)
FROM questions
GROUP BY license_type
ORDER BY table_name, license_type;
