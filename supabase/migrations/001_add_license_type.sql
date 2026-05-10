-- Migration: Add license_type support for multi-license platform
-- Date: 2026-05-10
-- Description: Adds license_type column to all relevant tables to support PNB, PER, PY, CY

-- =====================================================
-- 1. CREATE ENUM TYPE
-- =====================================================
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'license_type') THEN
        CREATE TYPE license_type AS ENUM ('PNB', 'PER', 'PY', 'CY');
    END IF;
END $$;

-- =====================================================
-- 2. ADD COLUMNS TO TABLES
-- =====================================================

-- Add license_type to exams table
ALTER TABLE exams
  ADD COLUMN IF NOT EXISTS license_type license_type NOT NULL DEFAULT 'PER';

-- Add license_type to questions table
ALTER TABLE questions
  ADD COLUMN IF NOT EXISTS license_type license_type NOT NULL DEFAULT 'PER';

-- Add license_type to exam_history table
ALTER TABLE exam_history
  ADD COLUMN IF NOT EXISTS license_type license_type NOT NULL DEFAULT 'PER';

-- Add license_type to user_failures table (nullable for backwards compatibility)
ALTER TABLE user_failures
  ADD COLUMN IF NOT EXISTS license_type license_type;

-- Add license_type to survival_scores table
ALTER TABLE survival_scores
  ADD COLUMN IF NOT EXISTS license_type license_type NOT NULL DEFAULT 'PER';

-- Add preferred_license_type to profiles table
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS preferred_license_type license_type DEFAULT 'PER';

-- =====================================================
-- 3. CREATE INDEXES FOR PERFORMANCE
-- =====================================================

-- Drop indexes if they exist (idempotent)
DROP INDEX IF EXISTS idx_exams_license_type;
DROP INDEX IF EXISTS idx_questions_license_type;
DROP INDEX IF EXISTS idx_exam_history_user_license;
DROP INDEX IF EXISTS idx_survival_scores_license;
DROP INDEX IF EXISTS idx_user_failures_license;

-- Create new indexes
CREATE INDEX idx_exams_license_type
  ON exams(license_type, is_active);

CREATE INDEX idx_questions_license_type
  ON questions(license_type);

CREATE INDEX idx_exam_history_user_license
  ON exam_history(user_id, license_type);

CREATE INDEX idx_survival_scores_license
  ON survival_scores(license_type, score DESC);

CREATE INDEX idx_user_failures_license
  ON user_failures(user_id, license_type)
  WHERE license_type IS NOT NULL;

-- =====================================================
-- 4. ADD COMMENTS FOR DOCUMENTATION
-- =====================================================

COMMENT ON COLUMN exams.license_type IS 'Tipo de título náutico (PNB, PER, PY, CY)';
COMMENT ON COLUMN questions.license_type IS 'Tipo de título al que pertenece esta pregunta';
COMMENT ON COLUMN exam_history.license_type IS 'Tipo de título del examen realizado';
COMMENT ON COLUMN survival_scores.license_type IS 'Tipo de título en modo supervivencia';
COMMENT ON COLUMN profiles.preferred_license_type IS 'Última licencia seleccionada por el usuario';

-- =====================================================
-- 5. MIGRATE EXISTING DATA
-- =====================================================

-- Mark all existing exams as PER
UPDATE exams
SET license_type = 'PER'
WHERE license_type IS NULL;

-- Mark all existing questions as PER
UPDATE questions
SET license_type = 'PER'
WHERE license_type IS NULL;

-- Mark all existing exam history as PER
UPDATE exam_history
SET license_type = 'PER'
WHERE license_type IS NULL;

-- Mark existing failures as PER (only where user_id exists)
UPDATE user_failures
SET license_type = 'PER'
WHERE license_type IS NULL
  AND user_id IS NOT NULL;

-- Mark existing survival scores as PER
UPDATE survival_scores
SET license_type = 'PER'
WHERE license_type IS NULL;

-- =====================================================
-- 6. VERIFICATION QUERY (for manual checking)
-- =====================================================

-- Uncomment to verify migration:
/*
SELECT
  'exams' as table_name,
  COUNT(*) as total_rows,
  COUNT(CASE WHEN license_type IS NULL THEN 1 END) as null_license_type,
  COUNT(CASE WHEN license_type = 'PER' THEN 1 END) as per_count
FROM exams
UNION ALL
SELECT
  'questions',
  COUNT(*),
  COUNT(CASE WHEN license_type IS NULL THEN 1 END),
  COUNT(CASE WHEN license_type = 'PER' THEN 1 END)
FROM questions
UNION ALL
SELECT
  'exam_history',
  COUNT(*),
  COUNT(CASE WHEN license_type IS NULL THEN 1 END),
  COUNT(CASE WHEN license_type = 'PER' THEN 1 END)
FROM exam_history
UNION ALL
SELECT
  'survival_scores',
  COUNT(*),
  COUNT(CASE WHEN license_type IS NULL THEN 1 END),
  COUNT(CASE WHEN license_type = 'PER' THEN 1 END)
FROM survival_scores;
*/
