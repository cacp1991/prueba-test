-- Ensure UPDATE on attempt_items enforces ownership in both USING and WITH CHECK
-- so a user cannot reassign an item to another user's attempt_id.
drop policy if exists "attempt_items_update_own" on public.attempt_items;
create policy "attempt_items_update_own" on public.attempt_items
  for update to authenticated
  using (
    exists (
      select 1 from public.exam_attempts a
      where a.id = attempt_id and a.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.exam_attempts a
      where a.id = attempt_id and a.user_id = (select auth.uid())
    )
  );
