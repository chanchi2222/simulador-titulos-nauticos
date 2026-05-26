-- ============================================================
-- supabase/improvements.sql
-- Mejoras de base de datos para Simulador PER Nacional Pro
-- Ejecutar en el SQL Editor de tu proyecto Supabase.
-- ============================================================


-- ────────────────────────────────────────────────────────────
-- 1. COLUMNA streak_count en profiles
--    Persiste la racha del usuario en la nube.
--    Si la columna ya existe, el IF NOT EXISTS la ignora.
-- ────────────────────────────────────────────────────────────
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS streak_count integer NOT NULL DEFAULT 0;


-- ────────────────────────────────────────────────────────────
-- 2. FUNCIÓN RPC get_random_questions
--    Devuelve preguntas aleatorias directamente en PostgreSQL
--    (ORDER BY RANDOM()) sin necesidad de descargar miles de IDs.
--
--    Parámetros:
--      p_limit  integer  – Número de preguntas a devolver (ej: 30)
--      p_region text     – Región a filtrar, o 'all' para todo España
--      p_license_type text – Licencia a filtrar: PNB, PER, PY o CY
--
--    Uso desde JS:
--      supabase.rpc('get_random_questions', { p_limit: 30, p_region: 'all', p_license_type: 'PER' })
-- ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION get_random_questions(
  p_limit  integer DEFAULT 30,
  p_region text    DEFAULT 'all',
  p_license_type text DEFAULT 'PER'
)
RETURNS SETOF questions
LANGUAGE sql
STABLE
AS $$
  SELECT q.*
  FROM   questions q
  LEFT JOIN exams e ON e.id = q.exam_id
  WHERE  q.module NOT ILIKE '%Carta%'                          -- excluir carta de navegación
    AND  (p_region = 'all' OR e.region = p_region)            -- filtro de región
    AND  q.license_type::text = p_license_type                 -- filtro de licencia
  ORDER  BY RANDOM()
  LIMIT  p_limit;
$$;

-- Permisos: cualquier usuario autenticado o anónimo puede llamar a la función
GRANT EXECUTE ON FUNCTION get_random_questions(integer, text, text) TO anon, authenticated;


-- ────────────────────────────────────────────────────────────
-- 3. ÍNDICE en exam_history(user_id, created_at)
--    Acelera la consulta de uso diario server-side que hace
--    access.service.js al sincronizar los límites.
-- ────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_exam_history_user_date
  ON exam_history (user_id, created_at);


-- ────────────────────────────────────────────────────────────
-- 4. ÍNDICE en exam_history(score)
--    Acelera el contador de graduados (score >= 32).
-- ────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_exam_history_score
  ON exam_history (score);


-- ────────────────────────────────────────────────────────────
-- 5. VERIFICACIÓN — comprueba que todo se creó correctamente
-- ────────────────────────────────────────────────────────────
-- Ejecuta estas queries para verificar:

-- Ver la columna streak_count:
-- SELECT column_name, data_type, column_default
-- FROM information_schema.columns
-- WHERE table_name = 'profiles' AND column_name = 'streak_count';

-- Probar la función RPC:
-- SELECT * FROM get_random_questions(5, 'all', 'PER');

-- Ver los índices creados:
-- SELECT indexname FROM pg_indexes WHERE tablename = 'exam_history';
