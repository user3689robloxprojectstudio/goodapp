create table if not exists public.script_live_sessions (
  script_id uuid not null references public.scripts(id) on delete cascade,
  session_id uuid not null,
  place_id text not null check (place_id ~ '^[0-9]{1,20}$'),
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (script_id, session_id)
);

create index if not exists script_live_sessions_recent_idx
  on public.script_live_sessions (last_seen_at desc);

alter table public.script_live_sessions enable row level security;

drop policy if exists "Live executor sessions are public" on public.script_live_sessions;
create policy "Live executor sessions are public" on public.script_live_sessions
  for select using (not public.site_is_locked() or public.is_admin());

grant select on public.script_live_sessions to anon, authenticated;

notify pgrst, 'reload schema';
