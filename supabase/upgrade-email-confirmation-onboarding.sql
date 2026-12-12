alter table public.profiles add column if not exists onboarding_complete boolean not null default true;
update public.profiles
  set onboarding_complete = false
  where username = 'creator_' || left(id::text, 8);
alter table public.profiles drop constraint if exists profiles_onboarding_complete_username_check;
alter table public.profiles add constraint profiles_onboarding_complete_username_check
  check (not onboarding_complete or username <> ('creator_' || left(id::text, 8)));

drop policy if exists "Profiles are public" on public.profiles;
create policy "Profiles are public" on public.profiles for select
  using ((not public.site_is_locked() and onboarding_complete) or id = auth.uid() or public.is_admin());

create or replace function public.create_profile_for_user()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' and public.site_is_locked() then
    raise exception 'Sign-up is unavailable while the site is in lockdown.';
  end if;
  if new.email_confirmed_at is not null then
    insert into public.profiles (id, username, onboarding_complete)
    values (new.id, 'creator_' || left(new.id::text, 8), false)
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert or update of email_confirmed_at on auth.users
  for each row execute procedure public.create_profile_for_user();
