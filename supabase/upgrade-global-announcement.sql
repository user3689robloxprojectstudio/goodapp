begin;

alter table public.site_settings
  add column if not exists announcement_enabled boolean not null default false,
  add column if not exists announcement_message text not null default '';

insert into public.site_settings (id) values (1) on conflict (id) do nothing;

create or replace function public.admin_set_global_announcement(announcement_active boolean, announcement_content text)
returns void language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;
  if announcement_content is null
    or char_length(btrim(announcement_content)) > 280
    or (announcement_active and char_length(btrim(announcement_content)) < 5) then
    raise exception 'An enabled announcement must be between 5 and 280 characters.';
  end if;
  update public.site_settings
  set announcement_enabled = announcement_active,
      announcement_message = btrim(announcement_content),
      updated_by = auth.uid(),
      updated_at = now()
  where id = 1;
  if not found then
    raise exception 'Site settings are unavailable.';
  end if;
end;
$$;

revoke all on function public.admin_set_global_announcement(boolean, text) from public;
grant execute on function public.admin_set_global_announcement(boolean, text) to authenticated;

notify pgrst, 'reload schema';
commit;
