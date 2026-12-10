-- P1.2 (2026-12-10): proteger las tablas de copia de seguridad expuestas.
--
-- exams_bak_20261207 (542 filas) y questions_bak_20261207 (20.041 filas)
-- estaban en el esquema público con RLS desactivado y privilegios completos
-- para anon y authenticated: se podían leer, insertar y borrar por API.
--
-- Con RLS activo y sin políticas, el acceso queda denegado salvo para
-- service_role (mantenimiento y scripts de backup). No se borra ninguna fila.
--
-- Rollback:
--   alter table public.exams_bak_20261207 disable row level security;
--   alter table public.questions_bak_20261207 disable row level security;
--   grant all on public.exams_bak_20261207 to anon, authenticated;
--   grant all on public.questions_bak_20261207 to anon, authenticated;

begin;

alter table public.exams_bak_20261207 enable row level security;
alter table public.questions_bak_20261207 enable row level security;

revoke all on public.exams_bak_20261207 from anon, authenticated;
revoke all on public.questions_bak_20261207 from anon, authenticated;

commit;
