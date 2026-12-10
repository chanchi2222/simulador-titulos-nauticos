-- P1.1 (2026-12-10): cerrar la lectura pública del historial de exámenes.
--
-- La política "Lectura pública de rankings" tenía `using (true)`: cualquier
-- cliente con la clave pública podía leer las 246 filas de todos los usuarios.
-- El ranking de la app usa survival_scores / ranking_global, no esta tabla.
--
-- Se conservan intactas las políticas de acceso propio (auth.uid() = user_id),
-- que P1.3 revisará y deduplicará por separado.
--
-- Rollback:
--   create policy "Lectura pública de rankings" on public.exam_history
--     for select to public using (true);

drop policy if exists "Lectura pública de rankings" on public.exam_history;
