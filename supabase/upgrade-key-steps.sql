begin;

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

alter table public.key_upload_progress enable row level security;
revoke all on public.key_upload_progress from public, anon, authenticated;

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
  left join public.key_upload_progress p on p.key_id = k.id and p.visitor_token = get_key_upload.visitor_token
  where k.id = target_key_id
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
  if visitor_token is null or step_index is null or step_index < 0 then raise exception 'Invalid key step.'; end if;
  select * into upload from public.key_uploads k where k.id = target_key_id
    and (k.visibility = 'unlisted' or k.owner_id = auth.uid()) and (not public.site_is_locked() or public.is_admin());
  if not found then raise exception 'This key is unavailable.'; end if;
  if step_index >= jsonb_array_length(upload.key_steps) then raise exception 'Invalid key step.'; end if;
  insert into public.key_upload_progress (key_id, visitor_token) values (target_key_id, visitor_token)
    on conflict (key_id, visitor_token) do nothing;
  select * into progress from public.key_upload_progress where key_id = target_key_id and visitor_token = start_key_upload_step.visitor_token for update;
  if progress.completed_steps <> step_index then raise exception 'Complete the previous steps first.'; end if;
  if progress.started_step is null then
    update public.key_upload_progress set started_step = step_index, started_at = now(), updated_at = now()
      where key_id = target_key_id and visitor_token = start_key_upload_step.visitor_token
      returning * into progress;
  end if;
  step_seconds := (upload.key_steps->step_index->>'seconds')::integer;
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
  if visitor_token is null or step_index is null or step_index < 0 then raise exception 'Invalid key step.'; end if;
  select * into upload from public.key_uploads k where k.id = target_key_id
    and (k.visibility = 'unlisted' or k.owner_id = auth.uid()) and (not public.site_is_locked() or public.is_admin());
  if not found then raise exception 'This key is unavailable.'; end if;
  if step_index >= jsonb_array_length(upload.key_steps) then raise exception 'Invalid key step.'; end if;
  select * into progress from public.key_upload_progress where key_id = target_key_id and visitor_token = complete_key_upload_step.visitor_token for update;
  if not found or progress.completed_steps <> step_index or progress.started_step is distinct from step_index then
    raise exception 'Open this step before continuing.';
  end if;
  step_seconds := (upload.key_steps->step_index->>'seconds')::integer;
  if now() < progress.started_at + (step_seconds * interval '1 second') then raise exception 'Wait for the countdown before continuing.'; end if;
  update public.key_upload_progress set completed_steps = step_index + 1, started_step = null, started_at = null, updated_at = now()
    where key_id = target_key_id and visitor_token = complete_key_upload_step.visitor_token;
  return step_index + 1;
end;
$$;

revoke all on function public.start_key_upload_step(uuid, uuid, integer) from public;
grant execute on function public.start_key_upload_step(uuid, uuid, integer) to anon, authenticated;
revoke all on function public.complete_key_upload_step(uuid, uuid, integer) from public;
grant execute on function public.complete_key_upload_step(uuid, uuid, integer) to anon, authenticated;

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

notify pgrst, 'reload schema';
commit;
