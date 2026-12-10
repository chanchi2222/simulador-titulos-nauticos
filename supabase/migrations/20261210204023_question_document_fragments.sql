-- Asociación de preguntas con páginas concretas de documentación náutica.
-- No modifica preguntas, respuestas ni documentos originales.
create table if not exists public.question_document_fragments (
 id uuid primary key default gen_random_uuid(),
 question_id bigint not null references public.questions(id) on delete cascade,
 document_id uuid not null references public.nautical_documents(id) on delete cascade,
 page_start integer not null check(page_start>=1),
 page_end integer,
 fragment_title text,
 fragment_type text not null default 'required' check(fragment_type in('required','complementary','example')),
 verification_status text not null default 'pending' check(verification_status in('pending','verified','rejected')),
 sort_order integer not null default 0,
 crop jsonb, notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint question_document_fragments_page_range_check check(page_end is null or page_end>=page_start)
);
create index if not exists idx_qdf_question_status_order on public.question_document_fragments(question_id,verification_status,sort_order);
create index if not exists idx_qdf_document on public.question_document_fragments(document_id);
alter table public.question_document_fragments enable row level security;
grant select on public.question_document_fragments to anon,authenticated;
drop policy if exists question_document_fragments_read_verified on public.question_document_fragments;
create policy question_document_fragments_read_verified on public.question_document_fragments for select to anon,authenticated using(
 verification_status='verified' and exists(select 1 from public.nautical_documents d where d.id=question_document_fragments.document_id and d.is_active=true and d.usage_rights in('publico','uso_autorizado'))
);
drop policy if exists nautical_documentation_read_authorized on storage.objects;
create policy nautical_documentation_read_authorized on storage.objects for select to anon,authenticated using(
 bucket_id='nautica-documentacion' and exists(select 1 from public.nautical_documents d where d.storage_path=storage.objects.name and d.is_active=true and d.usage_rights in('publico','uso_autorizado'))
);