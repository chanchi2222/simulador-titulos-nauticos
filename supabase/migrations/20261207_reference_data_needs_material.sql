-- ============================================================================
-- MIGRACIÓN: datos de referencia y marcado de preguntas irresolubles
-- Fecha: 2026-12-07
-- ============================================================================
--
-- CONTEXTO
--   Algunos ejercicios de PY y CY necesitan material externo que la app no
--   puede mostrar (Anuario de Mareas, Almanaque Náutico, carta náutica).
--   Sin ese material el alumno no puede resolverlos y se frustra.
--
-- SOLUCIÓN EN DOS PARTES
--
--   1. reference_data (jsonb)
--      Datos oficiales que SÍ se pueden obtener. Actualmente la tabla de
--      mareas del día, servida por la API del Instituto Hidrográfico de la
--      Marina. La app la muestra dentro de la propia pregunta.
--
--      Formato:
--      {
--        "type": "tide_table",
--        "source": "Instituto Hidrográfico de la Marina",
--        "source_url": "https://armada.defensa.gob.es/ihm/",
--        "port": "Chipiona",
--        "date": "2026-03-20",
--        "tides": [ {"hora":"02:45","altura":3.572,"tipo":"pleamar"}, ... ]
--      }
--
--   2. needs_material (text)
--      Motivo por el que la pregunta NO es resoluble en la app:
--        'anuario_mareas'  → falta la tabla de mareas del día
--        'almanaque'       → falta el Almanaque Náutico
--        'carta_nautica'   → falta la carta náutica del ejercicio
--
--      La app EXCLUYE estas preguntas de test aleatorio, simulacros y
--      práctica por tema (questions.service.js + RPC get_random_questions).
--      NO se excluyen al abrir un examen oficial concreto.
--
-- RESULTADO (2026-12-07)
--   PER: 16 con datos, 22 marcadas
--   PY:  38 con datos, 58 marcadas
--   CY:   0 con datos, 42 marcadas
--   PNB:  0 con datos,  0 marcadas
--
-- LIMITACIÓN CONOCIDA
--   La API del IHM solo sirve datos desde 2020. Los ejercicios anteriores
--   (29 en PY/PER) quedan marcados hasta disponer del Anuario en papel.
-- ============================================================================

ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS reference_data jsonb,
  ADD COLUMN IF NOT EXISTS needs_material text;

CREATE INDEX IF NOT EXISTS idx_questions_needs_material
  ON public.questions (needs_material)
  WHERE needs_material IS NOT NULL;

-- ────────────────────────────────────────────────────────────────────────────
-- RPC de preguntas aleatorias: versión corregida
--   · filtra por titulación (antes no lo hacía)
--   · excluye las preguntas con needs_material
--   · NO excluye el módulo "Carta": PY y CY las necesitan
-- ────────────────────────────────────────────────────────────────────────────

DROP FUNCTION IF EXISTS public.get_random_questions(integer, text);
DROP FUNCTION IF EXISTS public.get_random_questions(integer, text, public.license_type);

CREATE OR REPLACE FUNCTION public.get_random_questions(
  p_limit        integer DEFAULT 30,
  p_region       text    DEFAULT 'all',
  p_license_type text    DEFAULT 'PER'
)
RETURNS SETOF public.questions
LANGUAGE sql
STABLE
AS $function$
  SELECT q.*
  FROM   public.questions q
  LEFT JOIN public.exams e ON e.id = q.exam_id
  WHERE  q.license_type = p_license_type::public.license_type
    AND  q.needs_material IS NULL
    AND  (p_region = 'all' OR e.region = p_region)
  ORDER BY RANDOM()
  LIMIT p_limit;
$function$;

-- ────────────────────────────────────────────────────────────────────────────
-- Los valores concretos de reference_data y needs_material se aplican con:
--   node scripts/apply-reference-data.mjs
-- (genera el SQL a partir de los datos descargados del IHM)
-- ────────────────────────────────────────────────────────────────────────────
