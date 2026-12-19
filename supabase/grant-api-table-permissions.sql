grant usage on schema public to anon, authenticated, service_role;
grant insert on public.scripts to service_role;

grant select on public.profiles, public.categories, public.scripts, public.script_likes, public.comments, public.comment_likes to anon, authenticated;
grant select on public.script_live_sessions to anon, authenticated;
grant insert, update, delete on public.profiles, public.categories, public.scripts to authenticated;
grant insert, update, delete on public.script_likes, public.comments, public.comment_likes to authenticated;
grant select on public.script_feedback to anon, authenticated;
grant insert, update, delete on public.script_feedback to authenticated;
grant select, insert, delete on public.saved_scripts to authenticated;
grant select, insert, update on public.reports to authenticated;
grant select, update on public.notifications to authenticated;
grant execute on function public.is_admin() to anon, authenticated;

notify pgrst, 'reload schema';
