begin;

alter table public.scripts
  add column if not exists game_url text,
  add column if not exists game_icon_url text,
  add column if not exists has_key_system boolean not null default false,
  add column if not exists key_type text not null default 'free';

alter table public.scripts
  drop constraint if exists scripts_key_type_check;
alter table public.scripts
  add constraint scripts_key_type_check check (key_type in ('free', 'paid'));

create or replace function public.protect_script_metrics()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    if tg_op = 'INSERT' then
      new.featured := false;
      new.views := 0;
      new.moderation_status := 'active';
    else
      new.author_id := old.author_id;
      new.featured := old.featured;
      new.created_at := old.created_at;
      new.moderation_status := old.moderation_status;
      if coalesce(current_setting('app.increment_script_view', true), 'false') <> 'true'
        or new.views <> old.views + 1 then
        new.views := old.views;
      end if;
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.register_script_view(target_script_id uuid)
returns bigint language plpgsql security definer
set search_path = public
as $$
declare
  updated_views bigint;
begin
  if public.site_is_locked() and not public.is_admin() then
    return null;
  end if;
  perform set_config('app.increment_script_view', 'true', true);
  update public.scripts
    set views = views + 1
    where id = target_script_id
      and visibility = 'public'
      and moderation_status = 'active'
    returning views into updated_views;
  perform set_config('app.increment_script_view', 'false', true);
  return updated_views;
end;
$$;

revoke all on function public.register_script_view(uuid) from public;
grant execute on function public.register_script_view(uuid) to anon, authenticated;

commit;
