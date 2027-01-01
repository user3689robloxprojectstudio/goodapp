create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (char_length(username) between 3 and 24),
  bio text not null default '' check (char_length(bio) <= 280),
  avatar_url text,
  banner_url text,
  social_links jsonb not null default '{}'::jsonb check (jsonb_typeof(social_links) = 'object'),
  role text not null default 'user' check (role in ('user', 'admin')),
  verified boolean not null default false,
  onboarding_complete boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists banner_url text;
alter table public.profiles add column if not exists verified boolean not null default false;
alter table public.profiles add column if not exists onboarding_complete boolean not null default true;
alter table public.profiles add column if not exists social_links jsonb not null default '{}'::jsonb;
alter table public.profiles drop constraint if exists profiles_social_links_object_check;
alter table public.profiles add constraint profiles_social_links_object_check check (jsonb_typeof(social_links) = 'object');
update public.profiles
  set onboarding_complete = false
  where username = 'creator_' || left(id::text, 8);
alter table public.profiles drop constraint if exists profiles_onboarding_complete_username_check;
alter table public.profiles add constraint profiles_onboarding_complete_username_check
  check (not onboarding_complete or username <> ('creator_' || left(id::text, 8)));

create unique index if not exists profiles_username_ci_unique_idx on public.profiles (lower(username));

create table if not exists public.creator_follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followed_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);

create index if not exists creator_follows_by_followed_idx on public.creator_follows (followed_id, created_at desc);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  slug text unique not null,
  created_at timestamptz not null default now()
);

create table if not exists public.scripts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  title text not null check (char_length(title) between 4 and 100),
  description text not null check (char_length(description) between 20 and 2000),
  game_name text not null check (char_length(game_name) between 2 and 100),
  is_universal boolean not null default false,
  game_id text,
  game_url text,
  game_icon_url text,
  video_url text,
  has_key_system boolean not null default false,
  key_type text not null default 'free' check (key_type in ('free', 'paid')),
  source_code text not null check (char_length(source_code) between 1 and 50000),
  thumbnail_url text,
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  featured boolean not null default false,
  moderation_status text not null default 'active' check (moderation_status in ('active', 'banned')),
  views bigint not null default 0 check (views >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.scripts add column if not exists is_universal boolean not null default false;
alter table public.scripts drop constraint if exists scripts_universal_game_check;
alter table public.scripts add constraint scripts_universal_game_check
  check (not is_universal or (game_name = 'Universal' and game_id is null and game_url is null and game_icon_url is null));

create table if not exists public.key_uploads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 3 and 100),
  image_url text not null check (char_length(image_url) between 1 and 2048),
  key_value text not null check (char_length(btrim(key_value)) between 1 and 500),
  key_steps jsonb not null default '[]'::jsonb,
  visibility text not null default 'unlisted' check (visibility in ('unlisted', 'private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists key_uploads_owner_idx on public.key_uploads (owner_id, created_at desc);

alter table public.key_uploads add column if not exists key_steps jsonb not null default '[]'::jsonb;
create or replace function public.valid_key_steps(steps jsonb)
returns boolean language sql immutable
set search_path = public
as $$
  select case when jsonb_typeof(steps) = 'array' then jsonb_array_length(steps) <= 5 and
  not exists (select 1 from jsonb_array_elements(steps) step where
    jsonb_typeof(step.value) is distinct from 'object' or
    jsonb_typeof(step.value->'title') is distinct from 'string' or
    char_length(btrim(step.value->>'title')) not between 1 and 100 or
    jsonb_typeof(step.value->'url') is distinct from 'string' or
    char_length(step.value->>'url') > 2048 or
    (step.value->>'url') !~ '^https://[^/?# :@]+([/?#]|$)' or
    jsonb_typeof(step.value->'seconds') is distinct from 'number' or
    (case when jsonb_typeof(step.value->'seconds') = 'number' then (step.value->>'seconds')::numeric end) is null or
    (case when jsonb_typeof(step.value->'seconds') = 'number' then (step.value->>'seconds')::numeric end) not between 5 and 60 or
    (case when jsonb_typeof(step.value->'seconds') = 'number' then (step.value->>'seconds')::numeric end) <> trunc(case when jsonb_typeof(step.value->'seconds') = 'number' then (step.value->>'seconds')::numeric end)
  ) else false end;
$$;
grant execute on function public.valid_key_steps(jsonb) to anon, authenticated, service_role;
alter table public.key_uploads drop constraint if exists key_uploads_steps_check;
alter table public.key_uploads add constraint key_uploads_steps_check check (public.valid_key_steps(key_steps));

create table if not exists public.key_upload_progress (
  key_id uuid not null references public.key_uploads(id) on delete cascade,
  visitor_token uuid not null,
  completed_steps integer not null default 0 check (completed_steps >= 0),
  started_step integer check (started_step >= 0),
  started_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (key_id, visitor_token),
  check ((started_step is null) = (started_at is null))
);

create table if not exists public.script_likes (
  script_id uuid not null references public.scripts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  value smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (script_id, user_id)
);

create table if not exists public.script_feedback (
  script_id uuid not null references public.scripts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  works boolean not null,
  created_at timestamptz not null default now(),
  primary key (script_id, user_id)
);

create table if not exists public.saved_scripts (
  script_id uuid not null references public.scripts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (script_id, user_id)
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  script_id uuid not null references public.scripts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.comments(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.comment_likes (
  comment_id uuid not null references public.comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (comment_id, user_id)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  script_id uuid references public.scripts(id) on delete cascade,
  comment_id uuid references public.comments(id) on delete cascade,
  reason text not null check (char_length(reason) between 10 and 1000),
  status text not null default 'open' check (status in ('open', 'reviewed', 'resolved')),
  created_at timestamptz not null default now(),
  check ((script_id is not null)::integer + (comment_id is not null)::integer = 1)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  script_id uuid references public.scripts(id) on delete cascade,
  kind text not null check (kind in ('comment', 'like', 'reply')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.user_warnings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  admin_id uuid references public.profiles(id) on delete set null,
  reason text not null check (char_length(reason) between 5 and 2000),
  acknowledged_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.user_warnings add column if not exists acknowledged_at timestamptz;

create table if not exists public.user_good_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  admin_id uuid references public.profiles(id) on delete set null,
  message text not null check (char_length(message) between 5 and 2000),
  kind text not null default 'encouragement' check (kind in ('encouragement', 'script_note')),
  script_title text check (script_title is null or char_length(btrim(script_title)) between 1 and 100),
  acknowledged_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.user_good_messages add column if not exists kind text not null default 'encouragement';
alter table public.user_good_messages add column if not exists script_title text;
alter table public.user_good_messages drop constraint if exists user_good_messages_kind_check;
alter table public.user_good_messages add constraint user_good_messages_kind_check check (kind in ('encouragement', 'script_note'));
alter table public.user_good_messages drop constraint if exists user_good_messages_script_title_check;
alter table public.user_good_messages add constraint user_good_messages_script_title_check check (script_title is null or char_length(btrim(script_title)) between 1 and 100);

create table if not exists public.warning_removal_requests (
  id uuid primary key default gen_random_uuid(),
  warning_id uuid references public.user_warnings(id) on delete set null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  warning_reason text not null,
  request_message text not null check (char_length(request_message) between 5 and 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  admin_note text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists warning_removal_one_pending_per_warning
  on public.warning_removal_requests (warning_id)
  where status = 'pending' and warning_id is not null;

create table if not exists public.site_settings (
  id integer primary key check (id = 1),
  is_locked boolean not null default false,
  lockdown_message text not null default 'The site is temporarily unavailable while we perform maintenance.',
  announcement_enabled boolean not null default false,
  announcement_message text not null default '',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.site_settings (id) values (1) on conflict (id) do nothing;
alter table public.site_settings add column if not exists announcement_enabled boolean not null default false;
alter table public.site_settings add column if not exists announcement_message text not null default '';

create table if not exists public.account_moderation (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  is_banned boolean not null default false,
  ban_reason text,
  posting_locked boolean not null default false,
  posting_lock_reason text,
  updated_at timestamptz not null default now()
);

create index if not exists scripts_public_recent_idx on public.scripts (created_at desc) where visibility = 'public';
create index if not exists scripts_author_idx on public.scripts (author_id, created_at desc);
create index if not exists comments_script_idx on public.comments (script_id, created_at desc);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

create or replace function public.is_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select coalesce(auth.role() = 'service_role', false)
    or exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.site_is_locked()
returns boolean language sql stable security definer
set search_path = public
as $$
  select coalesce((select is_locked from public.site_settings where id = 1), false);
$$;

drop function if exists public.admin_issue_warning(uuid, text);
create or replace function public.admin_issue_warning(target_user_id uuid, warning_reason text, positive_message text)
returns uuid language plpgsql security definer
set search_path = public
as $$
declare
  created_warning_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;
  if target_user_id is null or not exists (select 1 from public.profiles where id = target_user_id) then
    raise exception 'The selected account does not exist.';
  end if;
  warning_reason := nullif(btrim(warning_reason), '');
  positive_message := nullif(btrim(positive_message), '');
  if warning_reason is null and positive_message is null then
    raise exception 'Provide a warning, a private positive message, or both.';
  end if;
  if warning_reason is not null and char_length(warning_reason) not between 5 and 2000 then
    raise exception 'Warning details must be between 5 and 2000 characters.';
  end if;
  if positive_message is not null and char_length(positive_message) not between 5 and 2000 then
    raise exception 'The positive message must be between 5 and 2000 characters.';
  end if;

  if warning_reason is not null then
    insert into public.user_warnings (user_id, admin_id, reason)
    values (target_user_id, auth.uid(), warning_reason)
    returning id into created_warning_id;
  end if;
  if positive_message is not null then
    insert into public.user_good_messages (user_id, admin_id, message)
    values (target_user_id, auth.uid(), positive_message);
  end if;
  return created_warning_id;
end;
$$;

create or replace function public.admin_ban_account(target_user_id uuid, reason_text text)
returns void language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;
  if target_user_id is null or not exists (select 1 from public.profiles where id = target_user_id) then
    raise exception 'The selected account does not exist.';
  end if;
  if exists (select 1 from public.profiles where id = target_user_id and role = 'admin') then
    raise exception 'Administrator accounts cannot be banned.';
  end if;
  if reason_text is null or char_length(btrim(reason_text)) not between 5 and 1000 then
    raise exception 'The ban reason must be between 5 and 1000 characters.';
  end if;

  insert into public.account_moderation (user_id, is_banned, ban_reason, updated_at)
  values (target_user_id, true, btrim(reason_text), now())
  on conflict (user_id) do update
    set is_banned = true,
        ban_reason = excluded.ban_reason,
        updated_at = excluded.updated_at;

  delete from public.script_likes where user_id = target_user_id;
  delete from public.comment_likes where user_id = target_user_id;
  delete from public.comments where author_id = target_user_id;
  delete from public.scripts where author_id = target_user_id;
end;
$$;

create or replace function public.can_post()
returns boolean language sql stable security definer
set search_path = public
as $$
  select public.is_admin() or (not public.site_is_locked() and exists (
    select 1 from public.profiles p
    left join public.account_moderation m on m.user_id = p.id
    where p.id = auth.uid()
      and not coalesce(m.is_banned, false)
      and not coalesce(m.posting_locked, false)
  ));
$$;

create or replace function public.can_use_account()
returns boolean language sql stable security definer
set search_path = public
as $$
  select public.is_admin() or (not public.site_is_locked() and exists (
    select 1 from public.profiles p
    left join public.account_moderation m on m.user_id = p.id
    where p.id = auth.uid() and not coalesce(m.is_banned, false)
  ));
$$;

create or replace function public.acknowledge_user_good_message(target_message_id uuid)
returns void language plpgsql security definer
set search_path = public
as $$
begin
  update public.user_good_messages
  set acknowledged_at = coalesce(acknowledged_at, now())
  where id = target_message_id and user_id = auth.uid() and public.can_use_account();
  if not found then
    raise exception 'Message not found or it does not belong to this account.';
  end if;
end;
$$;

create or replace function public.admin_send_script_note(target_username text, script_title text, note text)
returns void language plpgsql security definer
set search_path = public
as $$
declare
  creator_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;
  target_username := btrim(target_username);
  script_title := nullif(btrim(script_title), '');
  note := btrim(note);
  if target_username is null or char_length(target_username) not between 3 and 24 then
    raise exception 'Enter a creator username between 3 and 24 characters.';
  end if;
  if script_title is not null and char_length(script_title) > 100 then
    raise exception 'The script title must be 100 characters or fewer.';
  end if;
  if note is null or char_length(note) not between 5 and 2000 then
    raise exception 'The private note must be between 5 and 2000 characters.';
  end if;
  select id into creator_id from public.profiles where lower(username) = lower(target_username);
  if creator_id is null then
    raise exception 'No creator was found with that username.';
  end if;
  insert into public.user_good_messages (user_id, admin_id, message, kind, script_title)
  values (creator_id, auth.uid(), note, 'script_note', script_title);
end;
$$;

create or replace function public.admin_delete_script(target_script_id uuid)
returns void language plpgsql security definer
set search_path = public
as $$
declare
  script_row record;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;
  if target_script_id is null then
    raise exception 'Select a script to delete.';
  end if;
  select s.id, s.title, p.username into script_row
  from public.scripts s join public.profiles p on p.id = s.author_id
  where s.id = target_script_id for update of s;
  if not found then
    raise exception 'This script no longer exists. Refresh and try again.';
  end if;
  perform public.admin_send_script_note(script_row.username, script_row.title,
    'Hi! Thanks for sharing your script with the community. It was removed from the library. If it wasn’t working as expected, you’re welcome to update it and submit it again when it’s ready. If you have any questions, please feel free to reach out. Thanks for understanding!');
  delete from public.scripts where id = script_row.id;
end;
$$;

create or replace function public.request_warning_removal(target_warning_id uuid, request_details text)
returns uuid language plpgsql security definer
set search_path = public
as $$
declare
  target_reason text;
  created_request_id uuid;
begin
  if auth.uid() is null or not public.can_use_account() then
    raise exception 'Sign in with an active account to request warning removal.';
  end if;
  if request_details is null or char_length(btrim(request_details)) not between 5 and 1000 then
    raise exception 'Your request must be between 5 and 1000 characters.';
  end if;
  select reason into target_reason from public.user_warnings
  where id = target_warning_id and user_id = auth.uid();
  if not found then
    raise exception 'Warning not found or it does not belong to this account.';
  end if;

  insert into public.warning_removal_requests (warning_id, user_id, warning_reason, request_message)
  values (target_warning_id, auth.uid(), target_reason, btrim(request_details))
  returning id into created_request_id;
  return created_request_id;
exception
  when unique_violation then
    raise exception 'A removal request is already pending for this warning.';
end;
$$;

create or replace function public.admin_review_warning_removal(target_request_id uuid, approve boolean, review_note text default null)
returns void language plpgsql security definer
set search_path = public
as $$
declare
  target_warning_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;
  if review_note is not null and char_length(btrim(review_note)) > 1000 then
    raise exception 'Admin notes cannot exceed 1000 characters.';
  end if;
  select warning_id into target_warning_id from public.warning_removal_requests
  where id = target_request_id and status = 'pending'
  for update;
  if not found then
    raise exception 'Pending removal request not found.';
  end if;

  update public.warning_removal_requests
  set status = case when approve then 'approved' else 'denied' end,
      admin_note = nullif(btrim(review_note), ''),
      reviewed_by = auth.uid(),
      updated_at = now()
  where id = target_request_id;
  if approve and target_warning_id is not null then
    delete from public.user_warnings where id = target_warning_id;
  end if;
end;
$$;

create or replace function public.admin_delete_warning(target_warning_id uuid)
returns void language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;
  update public.warning_removal_requests
  set status = 'approved',
      admin_note = 'Removed by an administrator.',
      reviewed_by = auth.uid(),
      updated_at = now()
  where warning_id = target_warning_id and status = 'pending';
  delete from public.user_warnings where id = target_warning_id;
  if not found then
    raise exception 'Warning not found.';
  end if;
end;
$$;

create or replace function public.admin_set_site_lockdown(lock_enabled boolean, lock_message text)
returns void language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.';
  end if;
  if lock_message is null or char_length(btrim(lock_message)) not between 5 and 2000 then
    raise exception 'The lockdown message must be between 5 and 2000 characters.';
  end if;
  insert into public.site_settings (id, is_locked, lockdown_message, updated_by, updated_at)
  values (1, lock_enabled, btrim(lock_message), auth.uid(), now())
  on conflict (id) do update
  set is_locked = excluded.is_locked,
      lockdown_message = excluded.lockdown_message,
      updated_by = excluded.updated_by,
      updated_at = excluded.updated_at;
end;
$$;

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

create or replace function public.acknowledge_user_warning(target_warning_id uuid)
returns void language plpgsql security definer
set search_path = public
as $$
begin
  update public.user_warnings
  set acknowledged_at = coalesce(acknowledged_at, now())
  where id = target_warning_id and user_id = auth.uid() and public.can_use_account();
  if not found then
    raise exception 'Warning not found or it does not belong to this account.';
  end if;
end;
$$;

revoke all on function public.acknowledge_user_warning(uuid) from public;
grant execute on function public.acknowledge_user_warning(uuid) to authenticated;
revoke all on function public.acknowledge_user_good_message(uuid) from public;
grant execute on function public.acknowledge_user_good_message(uuid) to authenticated;
revoke all on function public.request_warning_removal(uuid, text) from public;
grant execute on function public.request_warning_removal(uuid, text) to authenticated;
revoke all on function public.admin_review_warning_removal(uuid, boolean, text) from public;
grant execute on function public.admin_review_warning_removal(uuid, boolean, text) to authenticated;
revoke all on function public.admin_delete_warning(uuid) from public;
grant execute on function public.admin_delete_warning(uuid) to authenticated;
revoke all on function public.admin_set_site_lockdown(boolean, text) from public;
grant execute on function public.admin_set_site_lockdown(boolean, text) to authenticated;
revoke all on function public.admin_set_global_announcement(boolean, text) from public;
grant execute on function public.admin_set_global_announcement(boolean, text) to authenticated;
revoke all on function public.admin_issue_warning(uuid, text, text) from public;
grant execute on function public.admin_issue_warning(uuid, text, text) to authenticated;
revoke all on function public.admin_ban_account(uuid, text) from public;
grant execute on function public.admin_ban_account(uuid, text) to authenticated;
revoke all on function public.admin_send_script_note(text, text, text) from public, anon;
grant execute on function public.admin_send_script_note(text, text, text) to authenticated;
revoke all on function public.admin_delete_script(uuid) from public, anon;
grant execute on function public.admin_delete_script(uuid) to authenticated;

create or replace function public.admin_dashboard_stats()
returns table (total_views bigint, open_reports bigint)
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  return query
    select
      coalesce((select sum(views) from public.scripts), 0)::bigint,
      (select count(*) from public.reports where status = 'open')::bigint;
end;
$$;

revoke all on function public.admin_dashboard_stats() from public;
grant execute on function public.admin_dashboard_stats() to authenticated;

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

create or replace function public.protect_profile_fields()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    new.id := old.id;
    new.role := old.role;
    new.verified := old.verified;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_fields_before_update on public.profiles;
create trigger protect_profile_fields_before_update
  before update on public.profiles
  for each row execute procedure public.protect_profile_fields();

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

drop trigger if exists protect_script_metrics_before_write on public.scripts;
create trigger protect_script_metrics_before_write
  before insert or update on public.scripts
  for each row execute procedure public.protect_script_metrics();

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

drop function if exists public.get_key_upload(uuid);
drop function if exists public.get_key_upload(uuid, uuid);
create or replace function public.get_key_upload(target_key_id uuid, visitor_token uuid default null)
returns table (id uuid, name text, image_url text, key_value text, visibility text, created_at timestamptz, is_owner boolean, key_steps jsonb, completed_steps integer, started_step integer, ready_at timestamptz)
language sql stable security definer
set search_path = public
as $$
  select k.id, k.name, k.image_url,
    case when k.owner_id = auth.uid() or jsonb_array_length(k.key_steps) = 0 or coalesce(p.completed_steps, 0) >= jsonb_array_length(k.key_steps) then k.key_value else null end,
    k.visibility, k.created_at, k.owner_id = auth.uid(), k.key_steps, coalesce(p.completed_steps, 0), p.started_step,
    case when p.started_step is not null then p.started_at + ((k.key_steps->p.started_step->>'seconds')::integer * interval '1 second') end
  from public.key_uploads k
  left join public.key_upload_progress p on p.key_id = k.id and p.visitor_token = $2
  where k.id = $1
    and (k.visibility = 'unlisted' or k.owner_id = auth.uid())
    and (not public.site_is_locked() or public.is_admin());
$$;

revoke all on function public.get_key_upload(uuid, uuid) from public;
grant execute on function public.get_key_upload(uuid, uuid) to anon, authenticated;

create or replace function public.start_key_upload_step(target_key_id uuid, visitor_token uuid, step_index integer)
returns timestamptz language plpgsql security definer
set search_path = public
as $$
declare
  upload public.key_uploads%rowtype;
  progress public.key_upload_progress%rowtype;
  step_seconds integer;
begin
  if $2 is null or $3 is null or $3 < 0 then raise exception 'Invalid key step.'; end if;
  select * into upload from public.key_uploads k where k.id = $1
    and (k.visibility = 'unlisted' or k.owner_id = auth.uid()) and (not public.site_is_locked() or public.is_admin());
  if not found then raise exception 'This key is unavailable.'; end if;
  if $3 >= jsonb_array_length(upload.key_steps) then raise exception 'Invalid key step.'; end if;
  insert into public.key_upload_progress (key_id, visitor_token) values ($1, $2)
    on conflict on constraint key_upload_progress_pkey do nothing;
  select p.* into progress from public.key_upload_progress p where p.key_id = $1 and p.visitor_token = $2 for update;
  if progress.completed_steps <> $3 then raise exception 'Complete the previous steps first.'; end if;
  if progress.started_step is null then
    update public.key_upload_progress p set started_step = $3, started_at = now(), updated_at = now()
      where p.key_id = $1 and p.visitor_token = $2
      returning p.* into progress;
  end if;
  step_seconds := (upload.key_steps->$3->>'seconds')::integer;
  return progress.started_at + (step_seconds * interval '1 second');
end;
$$;

create or replace function public.complete_key_upload_step(target_key_id uuid, visitor_token uuid, step_index integer)
returns integer language plpgsql security definer
set search_path = public
as $$
declare
  upload public.key_uploads%rowtype;
  progress public.key_upload_progress%rowtype;
  step_seconds integer;
begin
  if $2 is null or $3 is null or $3 < 0 then raise exception 'Invalid key step.'; end if;
  select * into upload from public.key_uploads k where k.id = $1
    and (k.visibility = 'unlisted' or k.owner_id = auth.uid()) and (not public.site_is_locked() or public.is_admin());
  if not found then raise exception 'This key is unavailable.'; end if;
  if $3 >= jsonb_array_length(upload.key_steps) then raise exception 'Invalid key step.'; end if;
  select p.* into progress from public.key_upload_progress p where p.key_id = $1 and p.visitor_token = $2 for update;
  if not found or progress.completed_steps <> $3 or progress.started_step is distinct from $3 then
    raise exception 'Open this step before continuing.';
  end if;
  step_seconds := (upload.key_steps->$3->>'seconds')::integer;
  if now() < progress.started_at + (step_seconds * interval '1 second') then raise exception 'Wait for the countdown before continuing.'; end if;
  update public.key_upload_progress p set completed_steps = $3 + 1, started_step = null, started_at = null, updated_at = now()
    where p.key_id = $1 and p.visitor_token = $2;
  return $3 + 1;
end;
$$;

revoke all on function public.start_key_upload_step(uuid, uuid, integer) from public;
grant execute on function public.start_key_upload_step(uuid, uuid, integer) to anon, authenticated;
revoke all on function public.complete_key_upload_step(uuid, uuid, integer) from public;
grant execute on function public.complete_key_upload_step(uuid, uuid, integer) to anon, authenticated;

alter table public.profiles enable row level security;
alter table public.creator_follows enable row level security;
alter table public.categories enable row level security;
alter table public.scripts enable row level security;
alter table public.key_uploads enable row level security;
alter table public.key_upload_progress enable row level security;
revoke all on public.key_upload_progress from public, anon, authenticated;
alter table public.script_likes enable row level security;
alter table public.script_feedback enable row level security;
alter table public.saved_scripts enable row level security;
alter table public.comments enable row level security;
alter table public.comment_likes enable row level security;
alter table public.reports enable row level security;
alter table public.notifications enable row level security;
alter table public.user_warnings enable row level security;
alter table public.user_good_messages enable row level security;
alter table public.warning_removal_requests enable row level security;
alter table public.site_settings enable row level security;
alter table public.account_moderation enable row level security;

drop policy if exists "Profiles are public" on public.profiles;
create policy "Profiles are public" on public.profiles for select
  using ((not public.site_is_locked() and onboarding_complete) or id = auth.uid() or public.is_admin());
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles for update using (auth.uid() = id and public.can_use_account()) with check (auth.uid() = id and public.can_use_account());
drop policy if exists "Admins manage profiles" on public.profiles;
create policy "Admins manage profiles" on public.profiles for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Creator follows are visible" on public.creator_follows;
create policy "Creator follows are visible" on public.creator_follows for select
  using (not public.site_is_locked() or follower_id = auth.uid() or followed_id = auth.uid() or public.is_admin());
drop policy if exists "Users follow creators" on public.creator_follows;
create policy "Users follow creators" on public.creator_follows for insert
  with check (follower_id = auth.uid() and followed_id <> auth.uid() and public.can_use_account() and not public.site_is_locked());
drop policy if exists "Users unfollow creators" on public.creator_follows;
create policy "Users unfollow creators" on public.creator_follows for delete
  using ((follower_id = auth.uid() and public.can_use_account()) or public.is_admin());

drop policy if exists "Categories are public" on public.categories;
create policy "Categories are public" on public.categories for select using (not public.site_is_locked() or public.is_admin());
drop policy if exists "Admins manage categories" on public.categories;
create policy "Admins manage categories" on public.categories for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public scripts are readable" on public.scripts;
create policy "Public scripts are readable" on public.scripts for select
  using (public.is_admin() or (not public.site_is_locked() and ((visibility = 'public' and moderation_status = 'active') or author_id = auth.uid())));

drop policy if exists "Users create own scripts" on public.scripts;
drop policy if exists "Users update own scripts" on public.scripts;
create policy "Users update own scripts" on public.scripts for update
  using ((author_id = auth.uid() and public.can_post()) or public.is_admin())
  with check ((author_id = auth.uid() and public.can_post()) or public.is_admin());
drop policy if exists "Users delete own scripts" on public.scripts;
create policy "Users delete own scripts" on public.scripts for delete using ((author_id = auth.uid() and public.can_use_account()) or public.is_admin());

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
    if old.key_steps is distinct from new.key_steps or old.key_value is distinct from new.key_value then
      delete from public.key_upload_progress where key_id = old.id;
    end if;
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

drop policy if exists "Likes are public" on public.script_likes;
create policy "Likes are public" on public.script_likes for select using (not public.site_is_locked() or public.is_admin());
drop policy if exists "Users manage own likes" on public.script_likes;
create policy "Users manage own likes" on public.script_likes for insert with check (user_id = auth.uid() and public.can_use_account());
drop policy if exists "Users update own likes" on public.script_likes;
create policy "Users update own likes" on public.script_likes for update using (user_id = auth.uid() and public.can_use_account()) with check (user_id = auth.uid() and public.can_use_account());
drop policy if exists "Users remove own likes" on public.script_likes;
create policy "Users remove own likes" on public.script_likes for delete using (user_id = auth.uid() and public.can_use_account());
drop policy if exists "Script feedback is public" on public.script_feedback;
create policy "Script feedback is public" on public.script_feedback for select using (not public.site_is_locked() or public.is_admin());
drop policy if exists "Users create own script feedback" on public.script_feedback;
create policy "Users create own script feedback" on public.script_feedback for insert with check (user_id = auth.uid() and public.can_use_account());
drop policy if exists "Users update own script feedback" on public.script_feedback;
create policy "Users update own script feedback" on public.script_feedback for update using (user_id = auth.uid() and public.can_use_account()) with check (user_id = auth.uid() and public.can_use_account());
drop policy if exists "Users remove own script feedback" on public.script_feedback;
create policy "Users remove own script feedback" on public.script_feedback for delete using (user_id = auth.uid() and public.can_use_account());
drop policy if exists "Users read own saved scripts" on public.saved_scripts;
create policy "Users read own saved scripts" on public.saved_scripts for select using (user_id = auth.uid() and public.can_use_account());
drop policy if exists "Users manage own saved scripts" on public.saved_scripts;
create policy "Users manage own saved scripts" on public.saved_scripts for insert with check (user_id = auth.uid() and public.can_use_account());
drop policy if exists "Users remove own saved scripts" on public.saved_scripts;
create policy "Users remove own saved scripts" on public.saved_scripts for delete using (user_id = auth.uid() and public.can_use_account());

drop policy if exists "Comments are public" on public.comments;
create policy "Comments are public" on public.comments for select using (not public.site_is_locked() or public.is_admin());
drop policy if exists "Signed-in users comment" on public.comments;
create policy "Signed-in users comment" on public.comments for insert with check (author_id = auth.uid() and public.can_post());
drop policy if exists "Users update own comments" on public.comments;
create policy "Users update own comments" on public.comments for update using ((author_id = auth.uid() and public.can_post()) or public.is_admin()) with check ((author_id = auth.uid() and public.can_post()) or public.is_admin());
drop policy if exists "Users delete own comments" on public.comments;
create policy "Users delete own comments" on public.comments for delete using ((author_id = auth.uid() and public.can_use_account()) or public.is_admin());
drop policy if exists "Comment likes are public" on public.comment_likes;
create policy "Comment likes are public" on public.comment_likes for select using (not public.site_is_locked() or public.is_admin());
drop policy if exists "Users manage own comment likes" on public.comment_likes;
create policy "Users manage own comment likes" on public.comment_likes for insert with check (user_id = auth.uid() and public.can_use_account());
drop policy if exists "Users remove own comment likes" on public.comment_likes;
create policy "Users remove own comment likes" on public.comment_likes for delete using (user_id = auth.uid() and public.can_use_account());

drop policy if exists "Users submit reports" on public.reports;
create policy "Users submit reports" on public.reports for insert with check (reporter_id = auth.uid() and public.can_use_account());
drop policy if exists "Users read own reports" on public.reports;
create policy "Users read own reports" on public.reports for select using ((reporter_id = auth.uid() and public.can_use_account()) or public.is_admin());
drop policy if exists "Admins review reports" on public.reports;
create policy "Admins review reports" on public.reports for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Users read own notifications" on public.notifications;
create policy "Users read own notifications" on public.notifications for select using (user_id = auth.uid() and public.can_use_account());
drop policy if exists "Users update own notifications" on public.notifications;
create policy "Users update own notifications" on public.notifications for update using (user_id = auth.uid() and public.can_use_account()) with check (user_id = auth.uid() and public.can_use_account());

drop policy if exists "Users read own warnings" on public.user_warnings;
create policy "Users read own warnings" on public.user_warnings for select using ((user_id = auth.uid() and public.can_use_account()) or public.is_admin());
drop policy if exists "Admins manage warnings" on public.user_warnings;
create policy "Admins manage warnings" on public.user_warnings for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "Users read own positive messages" on public.user_good_messages;
create policy "Users read own positive messages" on public.user_good_messages for select
  using ((user_id = auth.uid() and public.can_use_account()) or public.is_admin());
drop policy if exists "Users read own warning removal requests" on public.warning_removal_requests;
create policy "Users read own warning removal requests" on public.warning_removal_requests for select
  using ((user_id = auth.uid() and public.can_use_account()) or public.is_admin());
drop policy if exists "Site lockdown status is public" on public.site_settings;
create policy "Site lockdown status is public" on public.site_settings for select using (true);
drop policy if exists "Users read own moderation state" on public.account_moderation;
create policy "Users read own moderation state" on public.account_moderation for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "Admins manage account moderation" on public.account_moderation;
create policy "Admins manage account moderation" on public.account_moderation for all using (public.is_admin()) with check (public.is_admin());

insert into public.categories (name, slug) values
  ('Building', 'building'), ('UI & UX', 'ui-ux'), ('Gameplay', 'gameplay'),
  ('Utilities', 'utilities'), ('Learning', 'learning'), ('Effects', 'effects')
on conflict (slug) do nothing;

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
  with check (bucket_id = 'profile-media' and (storage.foldername(name))[1] = auth.uid()::text and public.can_use_account());
drop policy if exists "Users update own profile media" on storage.objects;
create policy "Users update own profile media" on storage.objects
  for update to authenticated
  using (bucket_id = 'profile-media' and (storage.foldername(name))[1] = auth.uid()::text and public.can_use_account())
  with check (bucket_id = 'profile-media' and (storage.foldername(name))[1] = auth.uid()::text and public.can_use_account());
drop policy if exists "Users delete own profile media" on storage.objects;
create policy "Users delete own profile media" on storage.objects
  for delete to authenticated
  using (bucket_id = 'profile-media' and (storage.foldername(name))[1] = auth.uid()::text and public.can_use_account());
drop policy if exists "Admins delete profile media" on storage.objects;
create policy "Admins delete profile media" on storage.objects
  for delete to authenticated using (bucket_id = 'profile-media' and public.is_admin());

grant usage on schema public to anon, authenticated, service_role;
grant insert on public.scripts to service_role;
grant insert on public.key_uploads to service_role;
revoke all on public.key_uploads from public, anon, authenticated;
grant select, update, delete on public.key_uploads to authenticated;

grant select on public.profiles, public.categories, public.scripts, public.script_likes, public.comments, public.comment_likes to anon, authenticated;
grant select on public.creator_follows to anon, authenticated;
grant insert, delete on public.creator_follows to authenticated;
grant insert, update, delete on public.profiles, public.categories, public.scripts to authenticated;
grant insert, update, delete on public.script_likes, public.comments, public.comment_likes to authenticated;
grant select on public.script_feedback to anon, authenticated;
grant insert, update, delete on public.script_feedback to authenticated;
grant select, insert, delete on public.saved_scripts to authenticated;
grant select, insert, update on public.reports to authenticated;
grant select, update on public.notifications to authenticated;
revoke all on public.user_warnings from public, anon, authenticated;
grant select on public.user_warnings to authenticated;
revoke all on public.user_good_messages, public.warning_removal_requests from public, anon, authenticated;
grant select on public.user_good_messages, public.warning_removal_requests to authenticated;
revoke all on public.site_settings from public, anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant select, insert, update, delete on public.account_moderation to authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.site_is_locked() to anon, authenticated;
grant execute on function public.can_post() to anon, authenticated;
grant execute on function public.can_use_account() to anon, authenticated;

notify pgrst, 'reload schema';
