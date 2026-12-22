grant usage on schema public to anon, authenticated, service_role;
grant insert on public.scripts to service_role;

do $$
begin
  if to_regclass('public.key_uploads') is not null then
    execute 'grant insert on public.key_uploads to service_role';
    execute 'revoke all on public.key_uploads from public, anon, authenticated';
    execute 'grant select, update, delete on public.key_uploads to authenticated';
  end if;
  if to_regprocedure('public.get_key_upload(uuid)') is not null then
    execute 'revoke all on function public.get_key_upload(uuid) from public';
    execute 'grant execute on function public.get_key_upload(uuid) to anon, authenticated';
  end if;
  if to_regprocedure('public.get_key_upload(uuid,uuid)') is not null then
    execute 'revoke all on function public.get_key_upload(uuid,uuid) from public';
    execute 'grant execute on function public.get_key_upload(uuid,uuid) to anon, authenticated';
  end if;
  if to_regprocedure('public.start_key_upload_step(uuid,uuid,integer)') is not null then
    execute 'revoke all on function public.start_key_upload_step(uuid,uuid,integer) from public';
    execute 'grant execute on function public.start_key_upload_step(uuid,uuid,integer) to anon, authenticated';
  end if;
  if to_regprocedure('public.complete_key_upload_step(uuid,uuid,integer)') is not null then
    execute 'revoke all on function public.complete_key_upload_step(uuid,uuid,integer) from public';
    execute 'grant execute on function public.complete_key_upload_step(uuid,uuid,integer) to anon, authenticated';
  end if;
end;
$$;

grant select on public.profiles, public.categories, public.scripts, public.script_likes, public.comments, public.comment_likes to anon, authenticated;
grant insert, update, delete on public.profiles, public.categories, public.scripts to authenticated;
grant insert, update, delete on public.script_likes, public.comments, public.comment_likes to authenticated;
grant select on public.script_feedback to anon, authenticated;
grant insert, update, delete on public.script_feedback to authenticated;
grant select, insert, delete on public.saved_scripts to authenticated;
grant select, insert, update on public.reports to authenticated;
grant select, update on public.notifications to authenticated;
grant execute on function public.is_admin() to anon, authenticated;

notify pgrst, 'reload schema';
