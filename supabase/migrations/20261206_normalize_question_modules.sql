-- ============================================================================
-- MIGRACIÓN: normalización de módulos de preguntas
-- Fecha: 2026-12-06
-- ============================================================================
--
-- PROBLEMA:
--   La app filtra la práctica por tema con  module ILIKE '%tema%'.
--   Los módulos en la BD tenían nombres inconsistentes (tildes, mayúsculas,
--   guiones bajos, sinónimos), lo que hacía que miles de preguntas fueran
--   inalcanzables desde "practicar por tema":
--     PER: 32,7% inalcanzables | PY: 34,5% | CY: 16,3%
--
-- SOLUCIÓN (dos pasos):
--   1. Normalizar las variantes de nombre a los nombres canónicos de config.js
--   2. Asignar módulo por POSICIÓN a las preguntas "General" que están en
--      exámenes de longitud oficial (la posición determina el tema según
--      RD 875/2014 — validado empíricamente en exámenes completos).
--
-- RESULTADO:
--     PER: 0% inalcanzables (era 32,7%)  → +2.277 preguntas
--     PNB: 0% inalcanzables              → +783 preguntas
--     PY:  11,3% inalcanzables (era 34,5%) → +1.020 preguntas
--     CY:  10,3% inalcanzables (era 16,3%) → +220 preguntas
--
-- NOTA IMPORTANTE:
--   Las 499 de PY y 360 de CY que siguen como "General" están en exámenes
--   REDUCIDOS (20 preguntas) donde la posición NO predice el tema: estos
--   exámenes cubren solo 2 de las 4 materias y la combinación varía.
--   Siguen siendo utilizables en examen, simulacro y test aleatorio;
--   solo no aparecen en "practicar por tema".
--
-- BACKUP: public.questions_modules_backup_20261206
-- ============================================================================

-- ────────────────────────────────────────────────────────────────────────────
-- PASO 1: normalizar variantes de nombre
-- ────────────────────────────────────────────────────────────────────────────

-- PER
UPDATE public.questions SET module = 'Carta de navegación'          WHERE license_type='PER' AND module IN ('Navegación: Carta Náutica','Navegación carta','carta_navegacion','Carta de navegacion');
UPDATE public.questions SET module = 'Reglamento (RIPA)'            WHERE license_type='PER' AND module = 'ripa';
UPDATE public.questions SET module = 'Balizamiento'                 WHERE license_type='PER' AND module = 'balizamiento';
UPDATE public.questions SET module = 'Teoría de la navegación'      WHERE license_type='PER' AND module IN ('teoria_navegacion','Teoría de navegación');
UPDATE public.questions SET module = 'Nomenclatura náutica'         WHERE license_type='PER' AND module IN ('nomenclatura_nautica','Teoría del buque','Propulsión mecánica');
UPDATE public.questions SET module = 'Seguridad'                    WHERE license_type='PER' AND module IN ('seguridad','Seguridad en la mar');
UPDATE public.questions SET module = 'Meteorología'                 WHERE license_type='PER' AND module = 'meteorologia';
UPDATE public.questions SET module = 'Emergencias en el mar'        WHERE license_type='PER' AND module IN ('emergencias_mar','emergencias','Emergencias en la mar','Primeros auxilios');
UPDATE public.questions SET module = 'Legislación'                  WHERE license_type='PER' AND module IN ('legislacion','Legislacion');
UPDATE public.questions SET module = 'Maniobra'                     WHERE license_type='PER' AND module IN ('maniobra_navegacion','Maniobra y navegación');
UPDATE public.questions SET module = 'Elementos de amarre y fondeo' WHERE license_type='PER' AND module IN ('elementos_amarre_fondeo','amarre_fondeo','Elementos de Amarre y Fondeo');

-- PNB
UPDATE public.questions SET module = 'Reglamento (RIPA)'            WHERE license_type='PNB' AND module = 'ripa';
UPDATE public.questions SET module = 'Balizamiento'                 WHERE license_type='PNB' AND module = 'balizamiento';
UPDATE public.questions SET module = 'Seguridad'                    WHERE license_type='PNB' AND module IN ('seguridad','Seguridad en la mar');
UPDATE public.questions SET module = 'Meteorología'                 WHERE license_type='PNB' AND module = 'meteorologia';
UPDATE public.questions SET module = 'Nomenclatura náutica'         WHERE license_type='PNB' AND module = 'nomenclatura_nautica';
UPDATE public.questions SET module = 'Legislación'                  WHERE license_type='PNB' AND module = 'legislacion';
UPDATE public.questions SET module = 'Elementos de amarre y fondeo' WHERE license_type='PNB' AND module = 'elementos_amarre_fondeo';

-- PY
UPDATE public.questions SET module = 'Teoría de navegación'         WHERE license_type='PY' AND module IN ('Teoría navegación','Teoria de navegacion');
UPDATE public.questions SET module = 'Meteorología'                 WHERE license_type='PY' AND module IN ('Meteorologia','METEOROLOGÍA');
UPDATE public.questions SET module = 'Navegación carta'             WHERE license_type='PY' AND module = 'Navegacion carta';
UPDATE public.questions SET module = 'Seguridad en la mar'          WHERE license_type='PY' AND module = 'SEGURIDAD EN LA MAR';

-- CY
UPDATE public.questions SET module = 'Meteorología'                 WHERE license_type='CY' AND module = 'Meteorologia';
UPDATE public.questions SET module = 'Inglés'                       WHERE license_type='CY' AND module = 'Ingles';
UPDATE public.questions SET module = 'Teoría de navegación'         WHERE license_type='CY' AND module = 'Teoria de navegacion';

-- ────────────────────────────────────────────────────────────────────────────
-- PASO 2: asignar módulo por posición a las "General" de exámenes completos
-- ────────────────────────────────────────────────────────────────────────────

UPDATE public.questions q SET module = CASE
    WHEN question_order BETWEEN 1  AND 4  THEN 'Nomenclatura náutica'
    WHEN question_order BETWEEN 5  AND 6  THEN 'Elementos de amarre y fondeo'
    WHEN question_order BETWEEN 7  AND 10 THEN 'Seguridad'
    WHEN question_order BETWEEN 11 AND 12 THEN 'Legislación'
    WHEN question_order BETWEEN 13 AND 17 THEN 'Balizamiento'
    WHEN question_order BETWEEN 18 AND 27 THEN 'Reglamento (RIPA)'
    WHEN question_order BETWEEN 28 AND 29 THEN 'Maniobra'
    WHEN question_order BETWEEN 30 AND 32 THEN 'Emergencias en el mar'
    WHEN question_order BETWEEN 33 AND 36 THEN 'Meteorología'
    WHEN question_order BETWEEN 37 AND 41 THEN 'Teoría de la navegación'
    WHEN question_order BETWEEN 42 AND 45 THEN 'Carta de navegación'
    ELSE q.module END
WHERE q.license_type = 'PER' AND q.module = 'General' AND q.question_order BETWEEN 1 AND 45
  AND (SELECT count(*) FROM public.questions x WHERE x.exam_id = q.exam_id) >= 45;

UPDATE public.questions q SET module = CASE
    WHEN question_order BETWEEN 1  AND 4  THEN 'Nomenclatura náutica'
    WHEN question_order BETWEEN 5  AND 6  THEN 'Elementos de amarre y fondeo'
    WHEN question_order BETWEEN 7  AND 10 THEN 'Seguridad'
    WHEN question_order BETWEEN 11 AND 12 THEN 'Legislación'
    WHEN question_order BETWEEN 13 AND 17 THEN 'Balizamiento'
    WHEN question_order BETWEEN 18 AND 27 THEN 'Reglamento (RIPA)'
    ELSE q.module END
WHERE q.license_type = 'PNB' AND q.module = 'General' AND q.question_order BETWEEN 1 AND 27
  AND (SELECT count(*) FROM public.questions x WHERE x.exam_id = q.exam_id) >= 27;

UPDATE public.questions q SET module = CASE
    WHEN question_order BETWEEN 1  AND 10 THEN 'Seguridad en la mar'
    WHEN question_order BETWEEN 11 AND 20 THEN 'Meteorología'
    WHEN question_order BETWEEN 21 AND 30 THEN 'Teoría de navegación'
    WHEN question_order BETWEEN 31 AND 40 THEN 'Navegación carta'
    ELSE q.module END
WHERE q.license_type = 'PY' AND q.module = 'General' AND q.question_order BETWEEN 1 AND 40
  AND (SELECT count(*) FROM public.questions x WHERE x.exam_id = q.exam_id) >= 40;

UPDATE public.questions q SET module = CASE
    WHEN question_order BETWEEN 1  AND 10 THEN 'Teoría de navegación'
    WHEN question_order BETWEEN 11 AND 20 THEN 'Cálculo de navegación'
    WHEN question_order BETWEEN 21 AND 30 THEN 'Meteorología'
    WHEN question_order BETWEEN 31 AND 40 THEN 'Inglés'
    ELSE q.module END
WHERE q.license_type = 'CY' AND q.module = 'General' AND q.question_order BETWEEN 1 AND 40
  AND (SELECT count(*) FROM public.questions x WHERE x.exam_id = q.exam_id) >= 40;
