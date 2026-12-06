begin;

create table if not exists public.creator_follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followed_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);

create index if not exists creator_follows_by_followed_idx on public.creator_follows (followed_id, created_at desc);
alter table public.creator_follows enable row level security;

drop policy if exists "Creator follows are visible" on public.creator_follows;
create policy "Creator follows are visible" on public.creator_follows for select
  using (not public.site_is_locked() or follower_id = auth.uid() or followed_id = auth.uid() or public.is_admin());
drop policy if exists "Users follow creators" on public.creator_follows;
create policy "Users follow creators" on public.creator_follows for insert
  with check (follower_id = auth.uid() and followed_id <> auth.uid() and public.can_use_account() and not public.site_is_locked());
drop policy if exists "Users unfollow creators" on public.creator_follows;
create policy "Users unfollow creators" on public.creator_follows for delete
  using ((follower_id = auth.uid() and public.can_use_account()) or public.is_admin());

grant select on public.creator_follows to anon, authenticated;
grant insert, delete on public.creator_follows to authenticated;

notify pgrst, 'reload schema';
commit;
