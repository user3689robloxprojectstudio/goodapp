begin;

grant usage on schema public to service_role;
grant insert on public.scripts to service_role;

drop policy if exists "Users create own scripts" on public.scripts;

commit;
