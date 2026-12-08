-- 20261207_secure_survival_scores.sql
-- Mismo tratamiento que exam_results: la puntuación de supervivencia se
-- recalcula en servidor y el cupo diario deja de depender de filas borrables.
--
-- Antes: js/exam.js enviaba `score` calculado en el navegador y la política de
-- insert solo comprobaba user_id, así que un POST con score=999 entraba en el
-- ranking de supervivencia.
--
-- Ahora: el cliente envía la secuencia de preguntas respondidas y la función
-- cuenta los aciertos contra questions.correct_index.

create or replace function public.submit_survival_score(
  p_license_type text,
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
  v_wrong   integer;
  v_best    integer;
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

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'empty_items';
  end if;

  if jsonb_array_length(p_items) > 500 then
    raise exception 'too_many_items';
  end if;

  select count(*),
         count(*) filter (where q.correct_index = nullif(i ->> 'selected', '')::int)
    into v_total, v_score
  from jsonb_array_elements(p_items) as i
  join public.questions q on q.id = (i ->> 'question_id')::bigint
  where q.license_type = p_license_type::public.license_type;

  if coalesce(v_total, 0) = 0 then
    raise exception 'questions_not_found';
  end if;

  -- La partida acaba al tercer fallo: más de tres no puede ser una partida real.
  v_wrong := v_total - v_score;
  if v_wrong > 3 then
    raise exception 'survival_run_invalid';
  end if;

  -- El cupo diario se cobra por partida jugada, sea o no récord.
  select coalesce(is_premium, false) into v_premium
  from public.profiles where id = v_user;

  select free_max into v_max from public.plan_limits where mode = 'survival';

  insert into public.usage_counters (user_id, day, mode, used)
  values (v_user, v_day, 'survival', 1)
  on conflict (user_id, day, mode) do update set used = usage_counters.used + 1
  returning used into v_used;

  if coalesce(v_premium, false) = false and v_max is not null and v_used > v_max then
    update public.usage_counters
       set used = used - 1
     where user_id = v_user and day = v_day and mode = 'survival';
    raise exception 'daily_limit_reached:survival';
  end if;

  -- Solo guardamos si mejora el récord, igual que hacía el cliente.
  select max(score) into v_best
  from public.survival_scores
  where user_id = v_user and license_type = p_license_type::public.license_type;

  if v_best is not null and v_best >= v_score then
    return jsonb_build_object('score', v_score, 'saved', false, 'best', v_best, 'used', v_used, 'limit', v_max);
  end if;

  insert into public.survival_scores (user_id, score, license_type)
  values (v_user, v_score, p_license_type::public.license_type);

  return jsonb_build_object('score', v_score, 'saved', true, 'best', v_score, 'used', v_used, 'limit', v_max);
end;
$$;

revoke all on function public.submit_survival_score(text, jsonb) from public;
grant execute on function public.submit_survival_score(text, jsonb) to authenticated;

-- Cerramos la escritura directa (el delete propio se mantiene, como en exam_results).
drop policy if exists "survival_scores_own_insert" on public.survival_scores;
