-- P1.3 — SQL EXACTO DE ELIMINACIÓN Y RECUPERACIÓN
-- Generado el 2026-12-10 como inventario. NO EJECUTADO.
-- La política 'Lectura pública de rankings' ya se eliminó en P1.1; su recuperación va al final.

-- ===== exam_history: 12 políticas pendientes =====
-- ELIMINACIÓN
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

-- RECUPERACIÓN
begin;
create policy "Guardar mis resultados" on public.exam_history
  for insert to public
  with check ((auth.uid() = user_id));
create policy "Own history" on public.exam_history
  for all to public
  using ((auth.uid() = user_id));
create policy "Read own exam history" on public.exam_history
  for select to public
  using ((auth.uid() = user_id));
create policy "Read own exam history1" on public.exam_history
  for insert to public
  with check ((auth.uid() = user_id));
create policy "Usuario borra su historial" on public.exam_history
  for delete to authenticated
  using ((auth.uid() = user_id));
create policy "Usuario guarda su examen" on public.exam_history
  for insert to authenticated
  with check ((auth.uid() = user_id));
create policy "Usuario ve su historial" on public.exam_history
  for select to authenticated
  using ((auth.uid() = user_id));
create policy "Usuarios guardan sus propios examenes" on public.exam_history
  for insert to public
  with check ((auth.uid() = user_id));
create policy "Usuarios pueden insertar su propio historial" on public.exam_history
  for insert to public
  with check ((auth.uid() = user_id));
create policy "Usuarios pueden leer su propio historial" on public.exam_history
  for select to public
  using ((auth.uid() = user_id));
create policy "Usuarios ven su propio historial" on public.exam_history
  for select to public
  using ((auth.uid() = user_id));
create policy "Ver mi propio historial" on public.exam_history
  for select to public
  using ((auth.uid() = user_id));
commit;

-- ===== exams: 4 políticas pendientes =====
-- ELIMINACIÓN
begin;
drop policy if exists "Exámenes públicos para lectura" on public.exams;
drop policy if exists "Lectura publica examenes" on public.exams;
drop policy if exists "Lectura pública de exámenes" on public.exams;
drop policy if exists "Public exams" on public.exams;
commit;

-- RECUPERACIÓN
begin;
create policy "Exámenes públicos para lectura" on public.exams
  for select to public
  using (true);
create policy "Lectura publica examenes" on public.exams
  for select to public
  using (true);
create policy "Lectura pública de exámenes" on public.exams
  for select to public
  using (true);
create policy "Public exams" on public.exams
  for select to public
  using (true);
commit;

-- ===== questions: 4 políticas pendientes =====
-- ELIMINACIÓN
begin;
drop policy if exists "Lectura publica preguntas" on public.questions;
drop policy if exists "Lectura pública de preguntas" on public.questions;
drop policy if exists "Preguntas públicas para lectura" on public.questions;
drop policy if exists "Public questions" on public.questions;
commit;

-- RECUPERACIÓN
begin;
create policy "Lectura publica preguntas" on public.questions
  for select to public
  using (true);
create policy "Lectura pública de preguntas" on public.questions
  for select to public
  using (true);
create policy "Preguntas públicas para lectura" on public.questions
  for select to public
  using (true);
create policy "Public questions" on public.questions
  for select to public
  using (true);
commit;

-- ===== user_favorites: 8 políticas pendientes =====
-- ELIMINACIÓN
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

-- RECUPERACIÓN
begin;
create policy "Añadir favoritos" on public.user_favorites
  for insert to public
  with check ((auth.uid() = user_id));
create policy "Borrar favorito" on public.user_favorites
  for delete to public
  using ((auth.uid() = user_id));
create policy "Borrar favoritos" on public.user_favorites
  for delete to public
  using ((auth.uid() = user_id));
create policy "Gestionar favoritos propios" on public.user_favorites
  for all to authenticated
  using ((auth.uid() = user_id));
create policy "Guardar favorito" on public.user_favorites
  for insert to public
  with check ((auth.uid() = user_id));
create policy "Own favorites" on public.user_favorites
  for all to public
  using ((auth.uid() = user_id));
create policy "Ver favoritos propios" on public.user_favorites
  for select to authenticated
  using ((auth.uid() = user_id));
create policy "Ver mis favoritos" on public.user_favorites
  for select to public
  using ((auth.uid() = user_id));
commit;

-- ===== ranking_global: 3 políticas pendientes =====
-- ELIMINACIÓN
begin;
drop policy if exists "Actualizar mi puntuación" on public.ranking_global;
drop policy if exists "Editar mi puntuación" on public.ranking_global;
drop policy if exists "Public read ranking" on public.ranking_global;
commit;

-- RECUPERACIÓN
begin;
create policy "Actualizar mi puntuación" on public.ranking_global
  for insert to public
  with check ((auth.uid() = user_id));
create policy "Editar mi puntuación" on public.ranking_global
  for update to public
  using ((auth.uid() = user_id));
create policy "Public read ranking" on public.ranking_global
  for select to anon, authenticated
  using (true);
commit;

-- ===== reports: 3 políticas pendientes =====
-- ELIMINACIÓN
begin;
drop policy if exists "Users can insert reports" on public.reports;
drop policy if exists "Usuarios envían reportes" on public.reports;
drop policy if exists "Usuarios pueden enviar reportes" on public.reports;
commit;

-- RECUPERACIÓN
begin;
create policy "Users can insert reports" on public.reports
  for insert to public
  with check ((auth.role() = 'authenticated'::text));
create policy "Usuarios envían reportes" on public.reports
  for insert to authenticated
  with check ((auth.uid() = user_id));
create policy "Usuarios pueden enviar reportes" on public.reports
  for insert to public
  with check ((auth.uid() = user_id));
commit;

-- ===== user_failures: 2 políticas pendientes =====
-- ELIMINACIÓN
begin;
drop policy if exists "Usuarios pueden insertar sus propios fallos" on public.user_failures;
drop policy if exists "Usuarios pueden ver sus propios fallos" on public.user_failures;
commit;

-- RECUPERACIÓN
begin;
create policy "Usuarios pueden insertar sus propios fallos" on public.user_failures
  for insert to public
  with check ((auth.uid() = user_id));
create policy "Usuarios pueden ver sus propios fallos" on public.user_failures
  for select to public
  using ((auth.uid() = user_id));
commit;

-- ===== graduates: 1 políticas pendientes =====
-- ELIMINACIÓN
begin;
drop policy if exists "Registrarme como titulado" on public.graduates;
commit;

-- RECUPERACIÓN
begin;
create policy "Registrarme como titulado" on public.graduates
  for insert to public
  with check ((auth.uid() = user_id));
commit;

-- ===== Política eliminada en P1.1 (recuperación) =====
begin;
create policy "Lectura pública de rankings" on public.exam_history
  for select to public
  using (true);
commit;
