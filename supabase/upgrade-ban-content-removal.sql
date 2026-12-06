create or replace function public.admin_ban_account(target_user_id uuid, reason_text text)
returns void language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;
  if target_user_id is null or not exists (select 1 from public.profiles where id = target_user_id) then
    raise exception 'The selected account does not exist.';
  end if;
  if exists (select 1 from public.profiles where id = target_user_id and role = 'admin') then
    raise exception 'Administrator accounts cannot be banned.';
  end if;
  if reason_text is null or char_length(btrim(reason_text)) not between 5 and 1000 then
    raise exception 'The ban reason must be between 5 and 1000 characters.';
  end if;

  insert into public.account_moderation (user_id, is_banned, ban_reason, updated_at)
  values (target_user_id, true, btrim(reason_text), now())
  on conflict (user_id) do update
    set is_banned = true,
        ban_reason = excluded.ban_reason,
        updated_at = excluded.updated_at;

  delete from public.script_likes where user_id = target_user_id;
  delete from public.comment_likes where user_id = target_user_id;
  delete from public.comments where author_id = target_user_id;
  delete from public.scripts where author_id = target_user_id;
end;
$$;

revoke all on function public.admin_ban_account(uuid, text) from public;
grant execute on function public.admin_ban_account(uuid, text) to authenticated;

notify pgrst, 'reload schema';
