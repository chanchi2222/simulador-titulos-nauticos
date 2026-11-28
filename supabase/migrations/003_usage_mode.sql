-- 003_usage_mode.sql
-- Motivo: AccessService necesita saber QUÉ tipo de actividad se hizo
-- (exam / topic / simulacro / survival) para contar los límites diarios
-- en el servidor. Antes se leía `mode` pero nunca se guardaba.
--
-- Aplicar en el SQL Editor de Supabase (o `supabase db push`) antes de
-- confiar en el control de límites server-side. El cliente funciona sin
-- esta migración: detecta la columna ausente y reintenta sin `mode`.

-- Tabla donde el cliente inserta los resultados.
ALTER TABLE IF EXISTS public.exam_results
  ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'exam';

-- Tabla de historial (en algunas instalaciones es una vista; si no admite
-- ALTER, se ignora sin romper la migración).
DO $$
BEGIN
  ALTER TABLE public.exam_history
    ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'exam';
EXCEPTION
  WHEN wrong_object_type THEN NULL; -- es una vista
  WHEN undefined_table THEN NULL;   -- no existe en esta instalación
END $$;

-- Acelera la consulta de uso diario (user_id + licencia + fecha).
CREATE INDEX IF NOT EXISTS idx_exam_results_user_license_date
  ON public.exam_results (user_id, license_type, created_at);

-- Rellena el histórico con un valor razonable si la columna se acaba de crear.
UPDATE public.exam_results
SET mode = 'exam'
WHERE mode IS NULL;

ANALYZE public.exam_results;
