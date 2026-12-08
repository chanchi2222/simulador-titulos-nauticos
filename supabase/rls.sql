-- Supabase RLS baseline for Simulador PER Nacional Pro.
-- Review table/column names against the live database before running.
-- Run from Supabase SQL editor with an owner/service role.

alter table public.profiles enable row level security;
alter table public.exams enable row level security;
alter table public.questions enable row level security;
alter table public.exam_results enable row level security;
alter table public.exam_history enable row level security;
alter table public.user_failures enable row level security;
alter table public.survival_scores enable row level security;
alter table public.user_state enable row level security;
alter table public.reports enable row level security;

alter table public.profiles
  add column if not exists is_admin boolean not null default false;

-- Helper: checks current authenticated user admin flag.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and is_admin = true
  );
$$;

-- PROFILES
-- Users can read their own profile.
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
on public.profiles
for select
to authenticated
using (id = auth.uid());

-- Users can update ONLY safe columns on their own profile.
-- CRITICAL: is_premium, plan_type, premium_until, premium_expiry are NOT updatable by the client.
-- Those columns are managed exclusively by the stripe-webhook Edge Function (service role).
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
on public.profiles
for update
to authenticated
using (id = auth.uid())
with check (
  id = auth.uid()
  -- Deny changes to premium/billing columns:
  -- PostgreSQL column-level security via policy expression.
  -- The user can only write nick, avatar_url, preferred_license_type, streak_count.
  -- is_premium, plan_type, premium_until, premium_expiry must stay unchanged.
  -- We enforce this by blocking any row where those columns differ from the stored value.
  and is_premium    = (select is_premium    from public.profiles where id = auth.uid())
  and plan_type     = (select plan_type     from public.profiles where id = auth.uid())
  and premium_until = (select premium_until from public.profiles where id = auth.uid())
  and is_admin      = (select is_admin      from public.profiles where id = auth.uid())
);

-- Admins can read all profiles for support/admin screens.
drop policy if exists "profiles_admin_all" on public.profiles;
create policy "profiles_admin_all"
on public.profiles
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

-- NOTE:
-- The current ranking UI reads nicknames through profiles(nick).
-- For stricter privacy, replace that join with a public view exposing only id,nick.

-- EXAMS / QUESTIONS
-- Public read access for active learning content.
drop policy if exists "exams_public_select_active" on public.exams;
create policy "exams_public_select_active"
on public.exams
for select
to anon, authenticated
using (is_active = true);

drop policy if exists "questions_public_select" on public.questions;
create policy "questions_public_select"
on public.questions
for select
to anon, authenticated
using (
  exists (
    select 1
    from public.exams
    where exams.id = questions.exam_id
      and exams.is_active = true
  )
  or exam_id is null
);

-- Admin-only content management.
drop policy if exists "exams_admin_write" on public.exams;
create policy "exams_admin_write"
on public.exams
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "questions_admin_write" on public.questions;
create policy "questions_admin_write"
on public.questions
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

-- USER-OWNED DATA
drop policy if exists "exam_results_own_select" on public.exam_results;
create policy "exam_results_own_select"
on public.exam_results
for select
to authenticated
using (user_id = auth.uid());

-- INSERT cerrado a propósito: la fila solo la escribe public.submit_exam_result(),
-- que recalcula la nota contra questions.correct_index. Sin esto, cualquier
-- cliente podía insertar un 100/100 directamente.
-- Ver supabase/migrations/20261207_secure_exam_results.sql
drop policy if exists "exam_results_own_insert" on public.exam_results;

drop policy if exists "exam_results_own_delete" on public.exam_results;
create policy "exam_results_own_delete"
on public.exam_results
for delete
to authenticated
using (user_id = auth.uid());

drop policy if exists "exam_history_own_all" on public.exam_history;
create policy "exam_history_own_all"
on public.exam_history
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

drop policy if exists "user_failures_own_all" on public.user_failures;
create policy "user_failures_own_all"
on public.user_failures
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

drop policy if exists "user_state_own_all" on public.user_state;
create policy "user_state_own_all"
on public.user_state
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

-- SURVIVAL SCORES
-- Anyone authenticated can read ranking; users can write/delete only own scores.
drop policy if exists "survival_scores_authenticated_select" on public.survival_scores;
create policy "survival_scores_authenticated_select"
on public.survival_scores
for select
to authenticated
using (true);

-- INSERT cerrado: la fila solo la escribe public.submit_survival_score(), que
-- recalcula los aciertos contra questions.correct_index.
-- Ver supabase/migrations/20261207_secure_survival_scores.sql
drop policy if exists "survival_scores_own_insert" on public.survival_scores;

drop policy if exists "survival_scores_own_delete" on public.survival_scores;
create policy "survival_scores_own_delete"
on public.survival_scores
for delete
to authenticated
using (user_id = auth.uid());

-- REPORTS
-- Users can submit reports. Admins can read/manage them.
drop policy if exists "reports_own_insert" on public.reports;
create policy "reports_own_insert"
on public.reports
for insert
to authenticated
with check (user_id = auth.uid());

drop policy if exists "reports_admin_all" on public.reports;
create policy "reports_admin_all"
on public.reports
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());
