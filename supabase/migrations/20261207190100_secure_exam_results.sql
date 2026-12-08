-- 20261207_secure_exam_results.sql
-- Puntuación verificada en servidor + cupo diario que el cliente no puede reiniciar.
--
-- Problema que arregla:
--   * js/exam.js calculaba la nota en el navegador y la insertaba tal cual en
--     exam_results, así que cualquiera podía escribir un 100/100 desde DevTools.
--   * El cupo diario se contaba leyendo esas mismas filas, y la política de
--     delete permitía borrarlas para reiniciar el contador.
--
-- Después de aplicar esto:
--   * exam_results solo se escribe desde submit_exam_result(), que recalcula la
--     nota comparando cada respuesta con questions.correct_index.
--   * El cupo vive en usage_counters, sin INSERT/UPDATE/DELETE para el cliente.
--
-- Aplicar con el service role (SQL editor de Supabase o `supabase db push`).

-- ── Cupo diario ────────────────────────────────────────────────────────────
create table if not exists public.usage_counters (
  user_id uuid    not null references auth.users(id) on delete cascade,
  day     date    not null default (now() at time zone 'utc')::date,
  mode    text    not null,
  used    integer not null default 0 check (used >= 0),
  primary key (user_id, day, mode)
);

alter table public.usage_counters enable row level security;

drop policy if exists usage_counters_select_own on public.usage_counters;
create policy usage_counters_select_own
on public.usage_counters
for select
to authenticated
using (user_id = auth.uid());

-- Sin políticas de INSERT/UPDATE/DELETE: solo la función de abajo escribe.

-- ── Límites del plan gratuito ──────────────────────────────────────────────
create table if not exists public.plan_limits (
  mode     text primary key,
  free_max integer not null
);

insert into public.plan_limits (mode, free_max) values
  ('exam',      2),
  ('topic',     5),
  ('simulacro', 5),
  ('survival',  2)
on conflict (mode) do update set free_max = excluded.free_max;

alter table public.plan_limits enable row level security;

drop policy if exists plan_limits_read on public.plan_limits;
create policy plan_limits_read
on public.plan_limits
for select
to authenticated
using (true);

-- ── Envío de resultado ─────────────────────────────────────────────────────
create or replace function public.submit_exam_result(
  p_exam_id      bigint,
  p_license_type text,
  p_mode         text,
  p_items        jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user    uuid := auth.uid();
  v_day     date := (now() at time zone 'utc')::date;
  v_total   integer;
  v_score   integer;
  v_used    integer;
  v_max     integer;
  v_premium boolean;
begin
  if v_user is null then
    raise exception 'not_authenticated';
  end if;

  if p_license_type not in ('PER', 'PNB', 'PY', 'CY') then
    raise exception 'bad_license_type:%', p_license_type;
  end if;

  if p_mode not in ('exam', 'topic', 'simulacro', 'survival') then
    raise exception 'bad_mode:%', p_mode;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'empty_items';
  end if;

  if jsonb_array_length(p_items) > 300 then
    raise exception 'too_many_items';
  end if;

  -- La nota sale de aquí, no del cliente.
  select count(*),
         count(*) filter (where q.correct_index = nullif(i ->> 'selected', '')::int)
    into v_total, v_score
  from jsonb_array_elements(p_items) as i
  join public.questions q on q.id = (i ->> 'question_id')::bigint
  where q.license_type = p_license_type::public.license_type;

  if coalesce(v_total, 0) = 0 then
    raise exception 'questions_not_found';
  end if;

  select coalesce(is_premium, false) into v_premium
  from public.profiles where id = v_user;

  select free_max into v_max from public.plan_limits where mode = p_mode;

  insert into public.usage_counters (user_id, day, mode, used)
  values (v_user, v_day, p_mode, 1)
  on conflict (user_id, day, mode) do update set used = usage_counters.used + 1
  returning used into v_used;

  if coalesce(v_premium, false) = false and v_max is not null and v_used > v_max then
    update public.usage_counters
       set used = used - 1
     where user_id = v_user and day = v_day and mode = p_mode;
    raise exception 'daily_limit_reached:%', p_mode;
  end if;

  insert into public.exam_results (user_id, exam_id, score, total_questions, license_type, mode)
  values (v_user, p_exam_id, v_score, v_total, p_license_type::public.license_type, p_mode);

  return jsonb_build_object('score', v_score, 'total', v_total, 'used', v_used, 'limit', v_max);
end;
$$;

revoke all on function public.submit_exam_result(bigint, text, text, jsonb) from public;
grant execute on function public.submit_exam_result(bigint, text, text, jsonb) to authenticated;

-- ── Cerrar la escritura directa ────────────────────────────────────────────
drop policy if exists exam_results_own_insert on public.exam_results;

-- El delete se mantiene: el usuario puede borrar su historial (derecho de
-- supresión). El cupo ya no depende de estas filas, así que borrarlas no
-- devuelve exámenes gratis.

-- ── Arranque: cupo de hoy con lo que ya hay en exam_results ────────────────
insert into public.usage_counters (user_id, day, mode, used)
select user_id,
       (created_at at time zone 'utc')::date as day,
       mode,
       count(*)
from public.exam_results
where (created_at at time zone 'utc')::date = (now() at time zone 'utc')::date
group by user_id, (created_at at time zone 'utc')::date, mode
on conflict (user_id, day, mode)
do update set used = greatest(usage_counters.used, excluded.used);
