-- Script para verificar y migrar datos existentes a license_type='PER'
-- Ejecutar DESPUÉS de la migración 001_add_license_type.sql

-- =====================================================
-- VERIFICACIÓN PRE-MIGRACIÓN
-- =====================================================

-- Ver estado actual de las tablas
SELECT
  'exams' as table_name,
  COUNT(*) as total_rows,
  COUNT(CASE WHEN license_type = 'PER' THEN 1 END) as per_count,
  COUNT(CASE WHEN license_type IS NULL THEN 1 END) as null_count
FROM exams
UNION ALL
SELECT
  'questions',
  COUNT(*),
  COUNT(CASE WHEN license_type = 'PER' THEN 1 END),
  COUNT(CASE WHEN license_type IS NULL THEN 1 END)
FROM questions
UNION ALL
SELECT
  'exam_history',
  COUNT(*),
  COUNT(CASE WHEN license_type = 'PER' THEN 1 END),
  COUNT(CASE WHEN license_type IS NULL THEN 1 END)
FROM exam_history
UNION ALL
SELECT
  'user_failures',
  COUNT(*),
  COUNT(CASE WHEN license_type = 'PER' THEN 1 END),
  COUNT(CASE WHEN license_type IS NULL THEN 1 END)
FROM user_failures
UNION ALL
SELECT
  'survival_scores',
  COUNT(*),
  COUNT(CASE WHEN license_type = 'PER' THEN 1 END),
  COUNT(CASE WHEN license_type IS NULL THEN 1 END)
FROM survival_scores;

-- =====================================================
-- MIGRACIÓN MANUAL (si la automática falló)
-- =====================================================

-- Solo ejecutar si hay NULLs en la verificación anterior

-- Marcar exámenes existentes como PER
UPDATE exams
SET license_type = 'PER'
WHERE license_type IS NULL;

-- Marcar preguntas existentes como PER
UPDATE questions
SET license_type = 'PER'
WHERE license_type IS NULL;

-- Marcar historial como PER
UPDATE exam_history
SET license_type = 'PER'
WHERE license_type IS NULL;

-- Marcar fallos como PER
UPDATE user_failures
SET license_type = 'PER'
WHERE license_type IS NULL;

-- Marcar survival scores como PER
UPDATE survival_scores
SET license_type = 'PER'
WHERE license_type IS NULL;

-- =====================================================
-- VERIFICACIÓN POST-MIGRACIÓN
-- =====================================================

-- Debe retornar 0 nulls en todas las tablas (excepto user_failures que acepta NULL)
SELECT
  'exams' as table_name,
  COUNT(CASE WHEN license_type IS NULL THEN 1 END) as remaining_nulls
FROM exams
UNION ALL
SELECT 'questions', COUNT(CASE WHEN license_type IS NULL THEN 1 END) FROM questions
UNION ALL
SELECT 'exam_history', COUNT(CASE WHEN license_type IS NULL THEN 1 END) FROM exam_history
UNION ALL
SELECT 'survival_scores', COUNT(CASE WHEN license_type IS NULL THEN 1 END) FROM survival_scores;

-- Ver distribución por tipo de licencia
SELECT
  'exams' as table_name,
  license_type,
  COUNT(*) as count
FROM exams
GROUP BY license_type
UNION ALL
SELECT 'questions', license_type::text, COUNT(*) FROM questions GROUP BY license_type
UNION ALL
SELECT 'exam_history', license_type::text, COUNT(*) FROM exam_history GROUP BY license_type
ORDER BY table_name, license_type;
