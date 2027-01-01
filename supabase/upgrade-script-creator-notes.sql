alter table public.user_good_messages add column if not exists kind text not null default 'encouragement';
alter table public.user_good_messages add column if not exists script_title text;
alter table public.user_good_messages drop constraint if exists user_good_messages_kind_check;
alter table public.user_good_messages add constraint user_good_messages_kind_check check (kind in ('encouragement', 'script_note'));
alter table public.user_good_messages drop constraint if exists user_good_messages_script_title_check;
alter table public.user_good_messages add constraint user_good_messages_script_title_check check (script_title is null or char_length(btrim(script_title)) between 1 and 100);

create or replace function public.admin_send_script_note(target_username text, script_title text, note text)
returns void language plpgsql security definer
set search_path = public
as $$
declare
  creator_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;
  target_username := btrim(target_username);
  script_title := nullif(btrim(script_title), '');
  note := btrim(note);
  if target_username is null or char_length(target_username) not between 3 and 24 then
    raise exception 'Enter a creator username between 3 and 24 characters.';
  end if;
  if script_title is not null and char_length(script_title) > 100 then
    raise exception 'The script title must be 100 characters or fewer.';
  end if;
  if note is null or char_length(note) not between 5 and 2000 then
    raise exception 'The private note must be between 5 and 2000 characters.';
  end if;
  select id into creator_id from public.profiles where lower(username) = lower(target_username);
  if creator_id is null then
    raise exception 'No creator was found with that username.';
  end if;
  insert into public.user_good_messages (user_id, admin_id, message, kind, script_title)
  values (creator_id, auth.uid(), note, 'script_note', script_title);
end;
$$;

create or replace function public.admin_delete_script(target_script_id uuid)
returns void language plpgsql security definer
set search_path = public
as $$
declare
  script_row record;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;
  if target_script_id is null then
    raise exception 'Select a script to delete.';
  end if;
  select s.id, s.title, p.username into script_row
  from public.scripts s join public.profiles p on p.id = s.author_id
  where s.id = target_script_id for update of s;
  if not found then
    raise exception 'This script no longer exists. Refresh and try again.';
  end if;
  perform public.admin_send_script_note(script_row.username, script_row.title,
    'Hi! Thanks for sharing your script with the community. It was removed from the library. If it wasn’t working as expected, you’re welcome to update it and submit it again when it’s ready. If you have any questions, please feel free to reach out. Thanks for understanding!');
  delete from public.scripts where id = script_row.id;
end;
$$;

revoke all on function public.admin_send_script_note(text, text, text) from public, anon;
grant execute on function public.admin_send_script_note(text, text, text) to authenticated;
revoke all on function public.admin_delete_script(uuid) from public, anon;
grant execute on function public.admin_delete_script(uuid) to authenticated;

notify pgrst, 'reload schema';
