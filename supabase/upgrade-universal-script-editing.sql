alter table public.scripts
  add column if not exists is_universal boolean not null default false;

alter table public.scripts
  drop constraint if exists scripts_universal_game_check;
alter table public.scripts
  add constraint scripts_universal_game_check
  check (not is_universal or (game_name = 'Universal' and game_id is null and game_url is null and game_icon_url is null));

drop policy if exists "Users update own scripts" on public.scripts;
create policy "Users update own scripts" on public.scripts for update
  using ((author_id = auth.uid() and public.can_post()) or public.is_admin())
  with check ((author_id = auth.uid() and public.can_post()) or public.is_admin());

notify pgrst, 'reload schema';
