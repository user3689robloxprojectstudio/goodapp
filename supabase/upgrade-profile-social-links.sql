begin;

alter table public.profiles
  add column if not exists social_links jsonb not null default '{}'::jsonb;

alter table public.profiles
  drop constraint if exists profiles_social_links_object_check;
alter table public.profiles
  add constraint profiles_social_links_object_check check (jsonb_typeof(social_links) = 'object');

do $$
declare
  duplicate_names text;
begin
  select string_agg(names, '; ')
  into duplicate_names
  from (
    select string_agg(username, ', ' order by username) as names
    from public.profiles
    group by lower(username)
    having count(*) > 1
  ) as collisions;

  if duplicate_names is not null then
    raise exception 'Rename these case-insensitive duplicate usernames before applying this migration: %', duplicate_names;
  end if;
end;
$$;

create unique index if not exists profiles_username_ci_unique_idx on public.profiles (lower(username));

commit;
