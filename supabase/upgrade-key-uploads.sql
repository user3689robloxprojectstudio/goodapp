begin;

create table if not exists public.key_uploads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 3 and 100),
  image_url text not null check (char_length(image_url) between 1 and 2048),
  key_value text not null check (char_length(btrim(key_value)) between 1 and 500),
  visibility text not null default 'unlisted' check (visibility in ('unlisted', 'private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists key_uploads_owner_idx on public.key_uploads (owner_id, created_at desc);

create or replace function public.get_key_upload(target_key_id uuid)
returns table (id uuid, name text, image_url text, key_value text, visibility text, created_at timestamptz, is_owner boolean)
language sql stable security definer
set search_path = public
as $$
  select k.id, k.name, k.image_url, k.key_value, k.visibility, k.created_at, k.owner_id = auth.uid()
  from public.key_uploads k
  where k.id = target_key_id
    and (k.visibility = 'unlisted' or k.owner_id = auth.uid())
    and (not public.site_is_locked() or public.is_admin());
$$;

revoke all on function public.get_key_upload(uuid) from public;
grant execute on function public.get_key_upload(uuid) to anon, authenticated;

alter table public.key_uploads enable row level security;

drop policy if exists "Owners read own key uploads" on public.key_uploads;
create policy "Owners read own key uploads" on public.key_uploads for select
  using (owner_id = auth.uid() and public.can_use_account());
drop policy if exists "Owners update own key uploads" on public.key_uploads;
create policy "Owners update own key uploads" on public.key_uploads for update
  using (owner_id = auth.uid() and public.can_post())
  with check (owner_id = auth.uid() and public.can_post());
drop policy if exists "Owners delete own key uploads" on public.key_uploads;
create policy "Owners delete own key uploads" on public.key_uploads for delete
  using (owner_id = auth.uid() and public.can_use_account());

create or replace function public.protect_key_upload_fields()
returns trigger language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    new.id := old.id;
    new.owner_id := old.owner_id;
    new.created_at := old.created_at;
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists protect_key_upload_fields_before_write on public.key_uploads;
create trigger protect_key_upload_fields_before_write
  before update on public.key_uploads
  for each row execute procedure public.protect_key_upload_fields();

grant usage on schema public to anon, authenticated, service_role;
grant insert on public.key_uploads to service_role;
revoke all on public.key_uploads from public, anon, authenticated;
grant select, update, delete on public.key_uploads to authenticated;

notify pgrst, 'reload schema';
commit;
