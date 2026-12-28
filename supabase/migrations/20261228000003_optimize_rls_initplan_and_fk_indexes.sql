-- Optimize RLS policies to evaluate auth.uid() once per statement instead of per row
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check (
    (select auth.uid()) = id
    and role = (select p.role from public.profiles p where p.id = (select auth.uid()))
  );

drop policy if exists "attempts_select_own" on public.exam_attempts;
create policy "attempts_select_own" on public.exam_attempts
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "attempts_insert_own" on public.exam_attempts;
create policy "attempts_insert_own" on public.exam_attempts
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "attempts_update_own" on public.exam_attempts;
create policy "attempts_update_own" on public.exam_attempts
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "attempt_items_select_own" on public.attempt_items;
create policy "attempt_items_select_own" on public.attempt_items
  for select to authenticated using (
    exists (
      select 1 from public.exam_attempts a
      where a.id = attempt_id and a.user_id = (select auth.uid())
    )
  );

drop policy if exists "attempt_items_insert_own" on public.attempt_items;
create policy "attempt_items_insert_own" on public.attempt_items
  for insert to authenticated with check (
    exists (
      select 1 from public.exam_attempts a
      where a.id = attempt_id and a.user_id = (select auth.uid())
    )
  );

-- Add covering indexes for all unindexed foreign keys
create index if not exists idx_attempt_items_question_id on public.attempt_items (question_id);
create index if not exists idx_attempt_items_selected_option_id on public.attempt_items (selected_option_id);
create index if not exists idx_content_ingestion_logs_module_id on public.content_ingestion_logs (module_id);
create index if not exists idx_content_ingestion_logs_triggered_by on public.content_ingestion_logs (triggered_by);
create index if not exists idx_exam_attempts_module_id on public.exam_attempts (module_id);
create index if not exists idx_exam_attempts_parent_attempt_id on public.exam_attempts (parent_attempt_id);
create index if not exists idx_questions_competency_id on public.questions (competency_id);
create index if not exists idx_study_resources_competency_id on public.study_resources (competency_id);
