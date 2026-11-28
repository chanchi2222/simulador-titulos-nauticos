-- ============================================================
-- supabase/setup_completo.sql
-- Simulador PER Nacional Pro — Setup completo de base de datos
--
-- INSTRUCCIONES:
--   1. Ve a https://supabase.com/dashboard → tu proyecto
--   2. Abre el SQL Editor
--   3. Pega TODO este archivo y pulsa "Run"
--
-- Es seguro ejecutarlo varias veces (todo usa IF NOT EXISTS / OR REPLACE).
-- ============================================================


-- ============================================================
-- BLOQUE 1: TABLAS BASE
-- Crea las tablas si no existen todavía.
-- ============================================================

-- profiles: datos extra del usuario (premium, nick, favoritos...)
CREATE TABLE IF NOT EXISTS public.profiles (
  id            uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- exams: metadatos de cada convocatoria oficial
CREATE TABLE IF NOT EXISTS public.exams (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title         text NOT NULL,
  region        text,
  year          integer,
  month         integer,
  pdf_url       text,
  pdf_url_navigation text,
  solutions_url text,
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- questions: banco de preguntas
CREATE TABLE IF NOT EXISTS public.questions (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  exam_id         bigint REFERENCES public.exams(id) ON DELETE CASCADE,
  question_text   text NOT NULL,
  options         jsonb,
  correct_index   integer,
  correct_option  text,
  module          text,
  explanation     text,
  image_url       text,
  question_number integer,
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- exam_results: resultados de exámenes completados
CREATE TABLE IF NOT EXISTS public.exam_results (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  exam_id         bigint REFERENCES public.exams(id) ON DELETE SET NULL,
  score           integer NOT NULL DEFAULT 0,
  total_questions integer NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- exam_history: tabla legacy de historial (compatibilidad)
CREATE TABLE IF NOT EXISTS public.exam_history (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id          uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  exam_id          bigint REFERENCES public.exams(id) ON DELETE SET NULL,
  general_correct  integer DEFAULT 0,
  general_total    integer DEFAULT 0,
  is_apto          boolean DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now()
);

-- user_failures: fallos acumulados por usuario
CREATE TABLE IF NOT EXISTS public.user_failures (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id bigint REFERENCES public.questions(id) ON DELETE CASCADE,
  exam_id     bigint REFERENCES public.exams(id) ON DELETE SET NULL,
  topic       text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- survival_scores: ranking del modo supervivencia
CREATE TABLE IF NOT EXISTS public.survival_scores (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  score      integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- user_state: sesión de examen guardada en la nube
CREATE TABLE IF NOT EXISTS public.user_state (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  state      jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- reports: reportes de errores en preguntas
CREATE TABLE IF NOT EXISTS public.reports (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id       uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  question_id   bigint REFERENCES public.questions(id) ON DELETE CASCADE,
  question_text text,
  issue_type    text,
  comment       text,
  created_at    timestamptz NOT NULL DEFAULT now()
);


-- ============================================================
-- BLOQUE 2: COLUMNAS — profiles
-- Añade todas las columnas necesarias al perfil de usuario.
-- ============================================================

-- Identificación y personalización
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS nick            text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url      text;

-- Sistema premium y pagos (Stripe)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_premium      boolean     NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS premium_until   date;        -- NULL = sin fecha límite (vitalicio o no PRO)

-- Administración
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_admin        boolean     NOT NULL DEFAULT false;

-- Favoritos VIP (preguntas guardadas)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS user_favorites  jsonb       NOT NULL DEFAULT '[]';

-- Racha diaria
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS streak_count    integer     NOT NULL DEFAULT 0;

-- Licencia preferida
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS preferred_license_type text DEFAULT 'PER';


-- ============================================================
-- BLOQUE 3: COLUMNAS — licencias (multi-título PNB/PER/PY/CY)
-- ============================================================

-- Enum para tipos de licencia
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'license_type') THEN
    CREATE TYPE license_type AS ENUM ('PNB', 'PER', 'PY', 'CY');
  END IF;
END $$;

ALTER TABLE public.exams          ADD COLUMN IF NOT EXISTS license_type license_type NOT NULL DEFAULT 'PER';
ALTER TABLE public.questions       ADD COLUMN IF NOT EXISTS license_type license_type NOT NULL DEFAULT 'PER';
ALTER TABLE public.exam_history    ADD COLUMN IF NOT EXISTS license_type license_type NOT NULL DEFAULT 'PER';
ALTER TABLE public.user_failures   ADD COLUMN IF NOT EXISTS license_type license_type;
ALTER TABLE public.survival_scores ADD COLUMN IF NOT EXISTS license_type license_type NOT NULL DEFAULT 'PER';


-- ============================================================
-- BLOQUE 4: COLUMNA mode en exam_results y exam_history
-- Necesario para los límites diarios server-side.
-- ============================================================

ALTER TABLE public.exam_results ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'exam';

DO $$ BEGIN
  ALTER TABLE public.exam_history ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'exam';
EXCEPTION
  WHEN wrong_object_type THEN NULL; -- es una vista, se ignora
  WHEN undefined_table   THEN NULL;
END $$;

-- Rellenar registros históricos sin mode
UPDATE public.exam_results  SET mode = 'exam' WHERE mode IS NULL;
UPDATE public.exam_history   SET mode = 'exam' WHERE mode IS NULL;


-- ============================================================
-- BLOQUE 5: BACKFILL license_type desde títulos de examen
-- Repara exámenes subidos antes de que existiera la columna.
-- ============================================================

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
    SELECT id, license_type,
      lower(translate(title, 'áéíóúüÁÉÍÓÚÜñÑ', 'aeiouuAEIOUUnN')) AS normalized_title
    FROM public.exams
  ) normalized
)
UPDATE public.exams e
SET license_type = i.inferred_license_type
FROM inferred i
WHERE e.id = i.id
  AND e.license_type IS DISTINCT FROM i.inferred_license_type;

-- Sincronizar license_type de preguntas con su examen
UPDATE public.questions q
SET license_type = e.license_type
FROM public.exams e
WHERE q.exam_id = e.id
  AND q.license_type IS DISTINCT FROM e.license_type;


-- ============================================================
-- BLOQUE 6: FUNCIÓN RPC get_random_questions
-- Aleatorización en servidor — evita descargar miles de IDs.
-- Respeta el fix de Bug 5: solo excluye Carta para PER/PNB.
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_random_questions(
  p_limit        integer DEFAULT 30,
  p_region       text    DEFAULT 'all',
  p_license_type text    DEFAULT 'PER'
)
RETURNS SETOF public.questions
LANGUAGE sql
STABLE
AS $$
  SELECT q.*
  FROM   public.questions q
  LEFT JOIN public.exams e ON e.id = q.exam_id
  WHERE
    -- Solo excluir Carta de Navegación para PER y PNB
    -- PY y CY necesitan esas preguntas (son temas centrales)
    (
      p_license_type IN ('PER', 'PNB')
      AND q.module NOT ILIKE '%Carta%'
    )
    OR p_license_type IN ('PY', 'CY')
  AND (p_region = 'all' OR e.region = p_region)
  AND q.license_type::text = p_license_type
  ORDER BY RANDOM()
  LIMIT p_limit;
$$;

GRANT EXECUTE ON FUNCTION public.get_random_questions(integer, text, text) TO anon, authenticated;


-- ============================================================
-- BLOQUE 7: TRIGGER — crear perfil automáticamente al registrarse
-- Cuando un usuario se registra en Auth, se crea su fila en profiles.
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id)
  VALUES (NEW.id)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- ============================================================
-- BLOQUE 8: ÍNDICES DE RENDIMIENTO
-- ============================================================

-- Exámenes
CREATE INDEX IF NOT EXISTS idx_exams_license_type        ON public.exams(license_type, is_active);

-- Preguntas
CREATE INDEX IF NOT EXISTS idx_questions_license_type    ON public.questions(license_type);
CREATE INDEX IF NOT EXISTS idx_questions_module          ON public.questions(module);
CREATE INDEX IF NOT EXISTS idx_questions_exam_id         ON public.questions(exam_id);

-- Resultados y límites diarios
CREATE INDEX IF NOT EXISTS idx_exam_results_user_license_date
  ON public.exam_results(user_id, license_type, created_at);

-- Historial
CREATE INDEX IF NOT EXISTS idx_exam_history_user_license ON public.exam_history(user_id, license_type);
CREATE INDEX IF NOT EXISTS idx_exam_history_user_date    ON public.exam_history(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_exam_history_score        ON public.exam_history(general_correct);

-- Fallos
CREATE INDEX IF NOT EXISTS idx_user_failures_license
  ON public.user_failures(user_id, license_type)
  WHERE license_type IS NOT NULL;

-- Supervivencia
CREATE INDEX IF NOT EXISTS idx_survival_scores_license   ON public.survival_scores(license_type, score DESC);


-- ============================================================
-- BLOQUE 9: SEGURIDAD — Row Level Security (RLS)
-- ============================================================

-- Activar RLS en todas las tablas
ALTER TABLE public.profiles        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_results    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_history    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_failures   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.survival_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_state      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports         ENABLE ROW LEVEL SECURITY;

-- Función helper: ¿es admin?
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND is_admin = true
  );
$$;

-- ── PROFILES ─────────────────────────────────────────────────
DROP POLICY IF EXISTS "profiles_select_own"  ON public.profiles;
CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid());

DROP POLICY IF EXISTS "profiles_insert_own"  ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "profiles_update_own"  ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "profiles_admin_all"   ON public.profiles;
CREATE POLICY "profiles_admin_all"
  ON public.profiles FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ── EXAMS / QUESTIONS (lectura pública) ──────────────────────
DROP POLICY IF EXISTS "exams_public_select_active" ON public.exams;
CREATE POLICY "exams_public_select_active"
  ON public.exams FOR SELECT TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "exams_admin_write" ON public.exams;
CREATE POLICY "exams_admin_write"
  ON public.exams FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "questions_public_select" ON public.questions;
CREATE POLICY "questions_public_select"
  ON public.questions FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exams
      WHERE exams.id = questions.exam_id AND exams.is_active = true
    ) OR exam_id IS NULL
  );

DROP POLICY IF EXISTS "questions_admin_write" ON public.questions;
CREATE POLICY "questions_admin_write"
  ON public.questions FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ── EXAM_RESULTS ─────────────────────────────────────────────
DROP POLICY IF EXISTS "exam_results_own_select" ON public.exam_results;
CREATE POLICY "exam_results_own_select"
  ON public.exam_results FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "exam_results_own_insert" ON public.exam_results;
CREATE POLICY "exam_results_own_insert"
  ON public.exam_results FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "exam_results_own_delete" ON public.exam_results;
CREATE POLICY "exam_results_own_delete"
  ON public.exam_results FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- ── EXAM_HISTORY ─────────────────────────────────────────────
DROP POLICY IF EXISTS "exam_history_own_all" ON public.exam_history;
CREATE POLICY "exam_history_own_all"
  ON public.exam_history FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ── USER_FAILURES ─────────────────────────────────────────────
DROP POLICY IF EXISTS "user_failures_own_all" ON public.user_failures;
CREATE POLICY "user_failures_own_all"
  ON public.user_failures FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ── USER_STATE ────────────────────────────────────────────────
DROP POLICY IF EXISTS "user_state_own_all" ON public.user_state;
CREATE POLICY "user_state_own_all"
  ON public.user_state FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ── SURVIVAL_SCORES ──────────────────────────────────────────
DROP POLICY IF EXISTS "survival_scores_authenticated_select" ON public.survival_scores;
CREATE POLICY "survival_scores_authenticated_select"
  ON public.survival_scores FOR SELECT TO authenticated
  USING (true); -- ranking público para usuarios logueados

DROP POLICY IF EXISTS "survival_scores_own_insert" ON public.survival_scores;
CREATE POLICY "survival_scores_own_insert"
  ON public.survival_scores FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "survival_scores_own_delete" ON public.survival_scores;
CREATE POLICY "survival_scores_own_delete"
  ON public.survival_scores FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- ── REPORTS ───────────────────────────────────────────────────
DROP POLICY IF EXISTS "reports_own_insert" ON public.reports;
CREATE POLICY "reports_own_insert"
  ON public.reports FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "reports_admin_all" ON public.reports;
CREATE POLICY "reports_admin_all"
  ON public.reports FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());


-- ============================================================
-- BLOQUE 10: VERIFICACIÓN FINAL
-- Ejecuta esto al final para confirmar que todo está bien.
-- ============================================================

SELECT
  'profiles'        AS tabla,
  COUNT(*)          AS columnas
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'profiles'

UNION ALL SELECT 'exams',           COUNT(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='exams'
UNION ALL SELECT 'questions',       COUNT(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='questions'
UNION ALL SELECT 'exam_results',    COUNT(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='exam_results'
UNION ALL SELECT 'user_failures',   COUNT(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='user_failures'
UNION ALL SELECT 'survival_scores', COUNT(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='survival_scores'

ORDER BY tabla;
