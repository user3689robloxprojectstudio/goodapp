begin;

do $$
declare
  target_user_id uuid;
  has_role_guard boolean;
begin
  select id
  into target_user_id
  from auth.users
  where lower(email) = lower('benjidaddy27@gmail.com')
  limit 1;

  if target_user_id is null then
    raise exception 'No Supabase account found for the configured administrator. Sign up first.';
  end if;

  select exists (
    select 1
    from pg_trigger
    where tgrelid = 'public.profiles'::regclass
      and tgname = 'protect_profile_fields_before_update'
      and not tgisinternal
  ) into has_role_guard;

  if has_role_guard then
    execute 'alter table public.profiles disable trigger protect_profile_fields_before_update';
  end if;

  insert into public.profiles (id, username, role)
  select
    id,
    coalesce(
      nullif(raw_user_meta_data->>'username', ''),
      'creator_' || left(replace(id::text, '-', ''), 16)
    ),
    'admin'
  from auth.users
  where id = target_user_id
  on conflict (id) do update set role = 'admin';

  if has_role_guard then
    execute 'alter table public.profiles enable trigger protect_profile_fields_before_update';
  end if;
end
$$;

commit;
