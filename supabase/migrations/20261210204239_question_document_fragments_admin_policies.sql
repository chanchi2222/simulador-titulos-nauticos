grant insert,update,delete on public.question_document_fragments to authenticated;
drop policy if exists question_document_fragments_admin_manage on public.question_document_fragments;
create policy question_document_fragments_admin_manage on public.question_document_fragments for all to authenticated using((select public.is_admin())) with check((select public.is_admin()));