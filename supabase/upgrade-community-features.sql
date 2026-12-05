begin;

alter table public.profiles add column if not exists banner_url text;

create table if not exists public.script_feedback (
  script_id uuid not null references public.scripts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  works boolean not null,
  created_at timestamptz not null default now(),
  primary key (script_id, user_id)
);

alter table public.script_feedback enable row level security;

drop policy if exists "Script feedback is public" on public.script_feedback;
create policy "Script feedback is public" on public.script_feedback
  for select using (true);
drop policy if exists "Users create own script feedback" on public.script_feedback;
create policy "Users create own script feedback" on public.script_feedback
  for insert with check (user_id = auth.uid());
drop policy if exists "Users update own script feedback" on public.script_feedback;
create policy "Users update own script feedback" on public.script_feedback
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Users remove own script feedback" on public.script_feedback;
create policy "Users remove own script feedback" on public.script_feedback
  for delete using (user_id = auth.uid());

grant usage on schema public to anon, authenticated;
grant select on public.script_feedback to anon, authenticated;
grant insert, update, delete on public.script_feedback to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-media',
  'profile-media',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Profile media is publicly readable" on storage.objects;
create policy "Profile media is publicly readable" on storage.objects
  for select using (bucket_id = 'profile-media');
drop policy if exists "Users upload own profile media" on storage.objects;
create policy "Users upload own profile media" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'profile-media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Users update own profile media" on storage.objects;
create policy "Users update own profile media" on storage.objects
  for update to authenticated
  using (bucket_id = 'profile-media' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'profile-media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Users delete own profile media" on storage.objects;
create policy "Users delete own profile media" on storage.objects
  for delete to authenticated
  using (bucket_id = 'profile-media' and (storage.foldername(name))[1] = auth.uid()::text);

notify pgrst, 'reload schema';
commit;
