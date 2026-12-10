-- P1.3a (2026-12-10): eliminar 27 políticas duplicadas equivalentes.
-- No incluye P1.3b: exams/questions (USING true), ranking_global 'Public read ranking'
-- ni reports 'Users can insert reports'. Esas quedan pendientes de autorización.
-- Cada bloque se aplicó en una transacción independiente; aquí se agrupan por tabla.
-- Recuperación: docs/P1.3-SQL.sql (bloques de CREATE POLICY).

-- exam_history: 12
begin;
drop policy if exists "Guardar mis resultados" on public.exam_history;
drop policy if exists "Own history" on public.exam_history;
drop policy if exists "Read own exam history" on public.exam_history;
drop policy if exists "Read own exam history1" on public.exam_history;
drop policy if exists "Usuario borra su historial" on public.exam_history;
drop policy if exists "Usuario guarda su examen" on public.exam_history;
drop policy if exists "Usuario ve su historial" on public.exam_history;
drop policy if exists "Usuarios guardan sus propios examenes" on public.exam_history;
drop policy if exists "Usuarios pueden insertar su propio historial" on public.exam_history;
drop policy if exists "Usuarios pueden leer su propio historial" on public.exam_history;
drop policy if exists "Usuarios ven su propio historial" on public.exam_history;
drop policy if exists "Ver mi propio historial" on public.exam_history;
commit;

-- user_favorites: 8
begin;
drop policy if exists "Añadir favoritos" on public.user_favorites;
drop policy if exists "Borrar favorito" on public.user_favorites;
drop policy if exists "Borrar favoritos" on public.user_favorites;
drop policy if exists "Gestionar favoritos propios" on public.user_favorites;
drop policy if exists "Guardar favorito" on public.user_favorites;
drop policy if exists "Own favorites" on public.user_favorites;
drop policy if exists "Ver favoritos propios" on public.user_favorites;
drop policy if exists "Ver mis favoritos" on public.user_favorites;
commit;

-- user_failures: 2
begin;
drop policy if exists "Usuarios pueden insertar sus propios fallos" on public.user_failures;
drop policy if exists "Usuarios pueden ver sus propios fallos" on public.user_failures;
commit;

-- graduates: 1
begin;
drop policy if exists "Registrarme como titulado" on public.graduates;
commit;

-- ranking_global: 2
begin;
drop policy if exists "Actualizar mi puntuación" on public.ranking_global;
drop policy if exists "Editar mi puntuación" on public.ranking_global;
commit;

-- reports: 2
begin;
drop policy if exists "Usuarios envían reportes" on public.reports;
drop policy if exists "Usuarios pueden enviar reportes" on public.reports;
commit;

