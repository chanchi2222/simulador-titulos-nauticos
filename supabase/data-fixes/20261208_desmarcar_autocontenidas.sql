-- ============================================================================
-- DATA FIX 2026-12-08
-- Corregir marcado de preguntas que NO necesitan material externo
-- ============================================================================
--
-- CONTEXTO
--   La migración 20261207_reference_data_needs_material.sql marcó 48 preguntas
--   PY con needs_material='anuario_mareas'. Al auditar los enunciados completos
--   se comprobó que 4 de ellas ya traen todos los datos de marea en el propio
--   texto (altura de la pleamar/bajamar y corrección aditiva), así que el
--   alumno SÍ puede resolverlas sin Anuario. Estaban mal marcadas.
--
--   Además, 2 preguntas de examen 2020+ se pueden rellenar con la API del IHM,
--   que sí cubre su fecha exacta.
--
-- RESULTADO
--   6 preguntas pasan de "bloqueadas" a "resolubles".
--   Las preguntas restantes siguen marcadas porque realmente necesitan el
--   Anuario de Mareas en papel (no existe versión digital pre-2020).
-- ============================================================================

-- 1) Autocontenidas: el enunciado da la altura de marea y la corrección.
--    15108 y 36448: "2ª Pleamar del día, cuya altura es de 1,80 metros"
--    15426: "Altura bajamar más próxima= 0,87 m. Corrección aditiva= 0,01 m."
--    15744: "Altura de la bajamar más próxima= 0,14 m. Corrección= 0,00 m."
UPDATE public.questions
   SET needs_material = NULL
 WHERE id IN (15108, 36448, 15426, 15744)
   AND needs_material = 'anuario_mareas';

-- 2) Datos oficiales del IHM para las que sí tienen fecha completa >= 2020.
--    (Los valores concretos se cargaron con scripts/fill-tide-reference.mjs;
--     aquí queda el registro del cambio de estado.)
--    14862: Barbate  2020-03-28
--    32870: Vigo     2025-07-09
UPDATE public.questions
   SET needs_material = NULL
 WHERE id IN (14862, 32870)
   AND reference_data IS NOT NULL;

-- ────────────────────────────────────────────────────────────────────────────
-- ESTADO TRAS ESTA CORRECCIÓN (verificado con SELECT sobre questions)
--
--   PNB: 0 bloqueadas
--   PER: 22 bloqueadas (20 carta_nautica + 2 anuario_mareas pre-2020)
--   PY:  52 bloqueadas (42 anuario_mareas + 10 carta_nautica)
--   CY:  42 bloqueadas (todas almanaque — el Almanaque SÍ está en el bucket,
--        falta integrarlo en la UI)
--
--   De las 42 PY con anuario_mareas:
--     27 → pre-2020 con fecha explícita (necesitan Anuario en papel)
--     15 → escenarios sin fecha propia o con puerto no identificado
-- ────────────────────────────────────────────────────────────────────────────
