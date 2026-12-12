create or replace function public.create_profile_for_user()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' and public.site_is_locked() then
    raise exception 'Sign-up is unavailable while the site is in lockdown.';
  end if;
  if new.email_confirmed_at is not null then
    insert into public.profiles (id, username)
    values (new.id, 'creator_' || left(new.id::text, 8))
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert or update of email_confirmed_at on auth.users
  for each row execute procedure public.create_profile_for_user();
