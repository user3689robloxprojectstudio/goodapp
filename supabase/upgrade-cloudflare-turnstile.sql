begin;

drop policy if exists "Users create own scripts" on public.scripts;

commit;
