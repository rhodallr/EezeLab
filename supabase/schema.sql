-- =============================================================================
-- EezeLab — Supabase schema
-- Run this whole file once in Supabase Dashboard → SQL Editor → New query → Run.
-- It is safe to re-run: objects are created with IF NOT EXISTS / OR REPLACE and
-- policies are dropped before being recreated.
--
-- Contents
--   1. Extensions
--   2. Tables: users_access, studies, study_secrets, study_tasks, participant_sessions
--   3. Helper functions (roles, permissions, share IDs)
--   4. Triggers (timestamps, column protection, auth user linking)
--  4b. Company-domain access (confirmed @eeze.com users get in automatically)
--   5. RPCs (passcodes, participant sessions, link regeneration)
--   6. Row Level Security policies
--   7. Storage bucket + storage policies for uploaded HTML prototypes
--   8. Backfill for projects that already have auth users
-- =============================================================================


-- ─────────────────────────────────────────────────────────────────────────────
-- 1. EXTENSIONS
-- ─────────────────────────────────────────────────────────────────────────────
create extension if not exists pgcrypto with schema extensions;


-- ─────────────────────────────────────────────────────────────────────────────
-- 2. TABLES
-- ─────────────────────────────────────────────────────────────────────────────

-- Team members allowed into the researcher app. A row is created when someone is
-- invited (user_id is null until they sign up) or automatically for the very
-- first person who signs up (who becomes the Owner).
create table if not exists public.users_access (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid unique references auth.users (id) on delete cascade,
  email       text not null unique,
  full_name   text,
  role        text not null default 'viewer'
              check (role in ('owner', 'admin', 'researcher', 'viewer')),
  invited_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint users_access_email_lowercase check (email = lower(email))
);

-- Share ID generator (URL-safe, 12 characters, ~72 bits of entropy).
create or replace function public.generate_share_id()
returns text
language sql
volatile
set search_path = ''
as $$
  select translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/', '-_');
$$;

create table if not exists public.studies (
  id              uuid primary key default gen_random_uuid(),
  share_id        text not null unique default public.generate_share_id(),
  title           text not null check (char_length(title) between 1 and 200),
  notes           text,
  status          text not null default 'draft'
                  check (status in ('draft', 'active', 'archived')),
  expiry_type     text not null default 'never'
                  check (expiry_type in ('never', 'date', 'views')),
  expires_at      timestamptz,
  max_views       integer check (max_views is null or max_views > 0),
  view_count      integer not null default 0,
  has_passcode    boolean not null default false,
  storage_prefix  text,            -- e.g. "<study-id>/v1733000000000"
  entry_file      text,            -- e.g. "index.html" or "app/index.html"
  file_name       text,            -- original upload name shown to researchers
  file_size       bigint,
  owner_id        uuid references public.users_access (user_id) on delete set null,
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint studies_expiry_date_required  check (expiry_type <> 'date'  or expires_at is not null),
  constraint studies_expiry_views_required check (expiry_type <> 'views' or max_views  is not null)
);

create index if not exists studies_owner_idx   on public.studies (owner_id);
create index if not exists studies_created_idx on public.studies (created_at desc);

-- Passcode hashes live in their own table with NO client policies, so they can
-- never be read through the API — only via the security-definer functions below.
create table if not exists public.study_secrets (
  study_id       uuid primary key references public.studies (id) on delete cascade,
  passcode_hash  text not null,
  updated_at     timestamptz not null default now()
);

create table if not exists public.study_tasks (
  id                 uuid primary key default gen_random_uuid(),
  study_id           uuid not null references public.studies (id) on delete cascade,
  position           integer not null default 0,
  title              text not null check (char_length(title) between 1 and 300),
  instructions       text,
  feedback_question  text,
  created_at         timestamptz not null default now()
);

create index if not exists study_tasks_study_idx on public.study_tasks (study_id, position);

create table if not exists public.participant_sessions (
  id              uuid primary key default gen_random_uuid(),
  study_id        uuid not null references public.studies (id) on delete cascade,
  started_at      timestamptz not null default now(),
  last_active_at  timestamptz not null default now(),
  completed_at    timestamptz,
  task_results    jsonb not null default '[]'::jsonb,  -- [{task_id, completed, completed_at, note, feedback}]
  notes           text,
  user_agent      text
);

create index if not exists participant_sessions_study_idx on public.participant_sessions (study_id, started_at desc);


-- ─────────────────────────────────────────────────────────────────────────────
-- 3. HELPER FUNCTIONS
-- ─────────────────────────────────────────────────────────────────────────────

-- Role of the signed-in user (null if they have no access row).
create or replace function public.current_access_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.users_access where user_id = auth.uid() limit 1;
$$;

create or replace function public.has_role(roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_access_role() = any (roles), false);
$$;

create or replace function public.is_team_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role(array['owner', 'admin', 'researcher', 'viewer']);
$$;

-- Owners/Admins can edit any study; Researchers can edit studies they own.
create or replace function public.can_edit_study(p_study_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.studies s
    where s.id = p_study_id
      and (
        public.has_role(array['owner', 'admin'])
        or (public.has_role(array['researcher']) and s.owner_id = auth.uid())
      )
  );
$$;

-- Safe text → uuid cast used by storage policies (returns null on bad input).
create or replace function public.try_uuid(p text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p::uuid;
exception when others then
  return null;
end;
$$;


-- ─────────────────────────────────────────────────────────────────────────────
-- 4. TRIGGERS
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists users_access_touch on public.users_access;
create trigger users_access_touch before update on public.users_access
  for each row execute function public.touch_updated_at();

drop trigger if exists studies_touch on public.studies;
create trigger studies_touch before update on public.studies
  for each row execute function public.touch_updated_at();

-- Clients (role "authenticated") may not tamper with counters or system columns.
-- Security-definer functions run as the table owner, so they are unaffected.
create or replace function public.protect_study_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' then
    if tg_op = 'INSERT' then
      new.view_count   := 0;
      new.has_passcode := false;
      new.share_id     := public.generate_share_id();
      new.created_by   := auth.uid();
    else
      new.view_count   := old.view_count;
      new.has_passcode := old.has_passcode;
      new.share_id     := old.share_id;
      new.created_by   := old.created_by;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists studies_protect on public.studies;
create trigger studies_protect before insert or update on public.studies
  for each row execute function public.protect_study_columns();

-- Normalise invite emails and link to an existing auth user if one already exists.
create or replace function public.prepare_users_access()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.email := lower(trim(new.email));
  if new.user_id is null then
    select u.id into new.user_id
    from auth.users u
    where lower(u.email) = new.email
    limit 1;
  end if;
  return new;
end;
$$;

drop trigger if exists users_access_prepare on public.users_access;
create trigger users_access_prepare before insert on public.users_access
  for each row execute function public.prepare_users_access();

-- When someone signs up: link them to their invite, or make the very first user the Owner.
-- Other sign-ups get access via company-domain rules (section 4b) once confirmed.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name');
begin
  update public.users_access
     set user_id   = new.id,
         full_name = coalesce(full_name, v_name)
   where email = lower(new.email)
     and user_id is null;

  if not found and not exists (select 1 from public.users_access) then
    insert into public.users_access (user_id, email, full_name, role)
    values (new.id, lower(new.email), v_name, 'owner');
  end if;

  -- Google sign-ins arrive already confirmed: apply company-domain access now.
  if new.email_confirmed_at is not null then
    perform public.grant_domain_access(new.id);
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();


-- ─────────────────────────────────────────────────────────────────────────────
-- 4b. COMPANY-DOMAIN ACCESS
--     Anyone who signs up with a CONFIRMED email on an allowed domain gets in
--     automatically with the default role below — no invite needed.
--     To change the domains or default role, edit these two functions and re-run.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.allowed_signup_domains()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['eeze.com'];
$$;

create or replace function public.domain_default_role()
returns text
language sql
immutable
set search_path = ''
as $$
  select 'researcher';   -- 'researcher' can create studies; use 'viewer' for read-only
$$;

-- Gives a confirmed user access if their email domain is allowed.
-- Returns their role, or null if they don't qualify.
create or replace function public.grant_domain_access(p_user_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  auth.users%rowtype;
  v_email text;
  v_role  text;
begin
  select * into v_user from auth.users where id = p_user_id;
  if not found or v_user.email is null then
    return null;
  end if;
  v_email := lower(v_user.email);

  -- Already on the team (or invited by email)? Link and return the role.
  update public.users_access set user_id = v_user.id
   where email = v_email and user_id is null;
  select role into v_role from public.users_access where user_id = v_user.id;
  if v_role is not null then
    return v_role;
  end if;

  if v_user.email_confirmed_at is null then
    return null;
  end if;
  if split_part(v_email, '@', 2) <> all (public.allowed_signup_domains()) then
    return null;
  end if;

  v_role := case when exists (select 1 from public.users_access) then public.domain_default_role() else 'owner' end;

  insert into public.users_access (user_id, email, full_name, role)
  values (
    v_user.id,
    v_email,
    coalesce(v_user.raw_user_meta_data ->> 'full_name', v_user.raw_user_meta_data ->> 'name'),
    v_role
  )
  on conflict (email) do update set user_id = excluded.user_id
  returning role into v_role;

  return v_role;
end;
$$;

-- Fires when a user confirms their email (email/password sign-ups).
create or replace function public.handle_user_confirmed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.grant_domain_access(new.id);
  return new;
end;
$$;

drop trigger if exists on_auth_user_confirmed on auth.users;
create trigger on_auth_user_confirmed
  after update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.handle_user_confirmed();

-- Called by the app when a signed-in user has no access row yet (safety net).
create or replace function public.claim_my_access()
returns text
language sql
security definer
set search_path = ''
as $$
  select public.grant_domain_access(auth.uid());
$$;

revoke all on function public.grant_domain_access(uuid) from public, anon, authenticated;
revoke all on function public.claim_my_access() from public, anon;
grant execute on function public.claim_my_access() to authenticated;


-- ─────────────────────────────────────────────────────────────────────────────
-- 5. RPCs
-- ─────────────────────────────────────────────────────────────────────────────

-- Set or clear a study passcode (bcrypt). Callable by researchers who can edit the study.
create or replace function public.set_study_passcode(p_study_id uuid, p_passcode text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_edit_study(p_study_id) then
    raise exception 'You do not have permission to edit this study' using errcode = '42501';
  end if;

  if p_passcode is null or length(trim(p_passcode)) = 0 then
    delete from public.study_secrets where study_id = p_study_id;
    update public.studies set has_passcode = false where id = p_study_id;
  else
    if length(p_passcode) < 4 then
      raise exception 'Passcode must be at least 4 characters' using errcode = '22023';
    end if;
    insert into public.study_secrets (study_id, passcode_hash, updated_at)
    values (p_study_id, extensions.crypt(p_passcode, extensions.gen_salt('bf', 10)), now())
    on conflict (study_id) do update
      set passcode_hash = excluded.passcode_hash,
          updated_at    = now();
    update public.studies set has_passcode = true where id = p_study_id;
  end if;
end;
$$;

-- Verify a participant passcode. Server-only (service role).
create or replace function public.verify_study_passcode(p_share_id text, p_passcode text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text;
begin
  select ss.passcode_hash into v_hash
  from public.studies s
  join public.study_secrets ss on ss.study_id = s.id
  where s.share_id = p_share_id;

  if v_hash is null or p_passcode is null then
    return false;
  end if;

  return v_hash = extensions.crypt(p_passcode, v_hash);
end;
$$;

-- Atomically check availability, count a view and open a participant session.
-- Server-only (service role). Returns {ok, session_id} or {ok:false, reason}.
create or replace function public.start_participant_session(p_share_id text, p_user_agent text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_study public.studies%rowtype;
  v_session_id uuid;
begin
  select * into v_study
  from public.studies
  where share_id = p_share_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if v_study.status <> 'active' then
    return jsonb_build_object('ok', false, 'reason', 'inactive');
  end if;
  if v_study.storage_prefix is null or v_study.entry_file is null then
    return jsonb_build_object('ok', false, 'reason', 'no_file');
  end if;
  if v_study.expiry_type = 'date' and v_study.expires_at <= now() then
    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;
  if v_study.expiry_type = 'views' and v_study.view_count >= v_study.max_views then
    return jsonb_build_object('ok', false, 'reason', 'view_limit');
  end if;

  update public.studies set view_count = view_count + 1 where id = v_study.id;

  insert into public.participant_sessions (study_id, user_agent)
  values (v_study.id, left(p_user_agent, 500))
  returning id into v_session_id;

  return jsonb_build_object('ok', true, 'session_id', v_session_id);
end;
$$;

-- Issue a brand-new share link (old links stop working immediately).
create or replace function public.regenerate_share_id(p_study_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_share text := public.generate_share_id();
begin
  if not public.can_edit_study(p_study_id) then
    raise exception 'You do not have permission to edit this study' using errcode = '42501';
  end if;
  update public.studies set share_id = v_share where id = p_study_id;
  return v_share;
end;
$$;

-- Function privileges
revoke all on function public.verify_study_passcode(text, text)       from public, anon, authenticated;
revoke all on function public.start_participant_session(text, text)   from public, anon, authenticated;
grant execute on function public.verify_study_passcode(text, text)     to service_role;
grant execute on function public.start_participant_session(text, text) to service_role;

revoke all on function public.set_study_passcode(uuid, text) from public, anon;
revoke all on function public.regenerate_share_id(uuid)      from public, anon;
grant execute on function public.set_study_passcode(uuid, text) to authenticated, service_role;
grant execute on function public.regenerate_share_id(uuid)      to authenticated, service_role;


-- ─────────────────────────────────────────────────────────────────────────────
-- 6. ROW LEVEL SECURITY
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.users_access         enable row level security;
alter table public.studies              enable row level security;
alter table public.study_secrets        enable row level security;
alter table public.study_tasks          enable row level security;
alter table public.participant_sessions enable row level security;

-- users_access: team members can see the team. All writes go through the
-- server API (service role) which enforces Owner/Admin rules.
drop policy if exists "Team can view team members" on public.users_access;
create policy "Team can view team members" on public.users_access
  for select to authenticated
  using (public.is_team_member() or user_id = auth.uid());

-- studies
drop policy if exists "Team can view studies" on public.studies;
create policy "Team can view studies" on public.studies
  for select to authenticated
  using (public.is_team_member());

drop policy if exists "Researchers can create studies" on public.studies;
create policy "Researchers can create studies" on public.studies
  for insert to authenticated
  with check (
    public.has_role(array['owner', 'admin', 'researcher'])
    and (
      owner_id = auth.uid()
      or public.has_role(array['owner', 'admin'])
    )
  );

drop policy if exists "Editors can update studies" on public.studies;
create policy "Editors can update studies" on public.studies
  for update to authenticated
  using (public.can_edit_study(id))
  with check (
    public.has_role(array['owner', 'admin'])
    or (public.has_role(array['researcher']) and owner_id = auth.uid())
  );

drop policy if exists "Editors can delete studies" on public.studies;
create policy "Editors can delete studies" on public.studies
  for delete to authenticated
  using (public.can_edit_study(id));

-- study_secrets: intentionally no policies (service role / definer functions only).

-- study_tasks
drop policy if exists "Team can view tasks" on public.study_tasks;
create policy "Team can view tasks" on public.study_tasks
  for select to authenticated
  using (public.is_team_member());

drop policy if exists "Editors can insert tasks" on public.study_tasks;
create policy "Editors can insert tasks" on public.study_tasks
  for insert to authenticated
  with check (public.can_edit_study(study_id));

drop policy if exists "Editors can update tasks" on public.study_tasks;
create policy "Editors can update tasks" on public.study_tasks
  for update to authenticated
  using (public.can_edit_study(study_id))
  with check (public.can_edit_study(study_id));

drop policy if exists "Editors can delete tasks" on public.study_tasks;
create policy "Editors can delete tasks" on public.study_tasks
  for delete to authenticated
  using (public.can_edit_study(study_id));

-- participant_sessions: written only by the server (service role).
drop policy if exists "Team can view participant sessions" on public.participant_sessions;
create policy "Team can view participant sessions" on public.participant_sessions
  for select to authenticated
  using (public.is_team_member());

drop policy if exists "Editors can delete participant sessions" on public.participant_sessions;
create policy "Editors can delete participant sessions" on public.participant_sessions
  for delete to authenticated
  using (public.can_edit_study(study_id));


-- ─────────────────────────────────────────────────────────────────────────────
-- 7. STORAGE — private bucket for uploaded prototypes
--    Files live at  prototypes/<study-id>/<version>/<path>
-- ─────────────────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit)
values ('prototypes', 'prototypes', false, 52428800)   -- 50 MB per file
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit;

drop policy if exists "EezeLab team can read prototypes" on storage.objects;
create policy "EezeLab team can read prototypes" on storage.objects
  for select to authenticated
  using (bucket_id = 'prototypes' and public.is_team_member());

drop policy if exists "EezeLab editors can upload prototypes" on storage.objects;
create policy "EezeLab editors can upload prototypes" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'prototypes'
    and public.can_edit_study(public.try_uuid((storage.foldername(name))[1]))
  );

drop policy if exists "EezeLab editors can update prototypes" on storage.objects;
create policy "EezeLab editors can update prototypes" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'prototypes'
    and public.can_edit_study(public.try_uuid((storage.foldername(name))[1]))
  );

drop policy if exists "EezeLab editors can delete prototypes" on storage.objects;
create policy "EezeLab editors can delete prototypes" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'prototypes'
    and public.can_edit_study(public.try_uuid((storage.foldername(name))[1]))
  );


-- ─────────────────────────────────────────────────────────────────────────────
-- 8. BACKFILL — only matters if users signed up before this schema was run
-- ─────────────────────────────────────────────────────────────────────────────
update public.users_access ua
   set user_id = u.id
  from auth.users u
 where ua.user_id is null
   and lower(u.email) = ua.email;

insert into public.users_access (user_id, email, role)
select u.id, lower(u.email), 'owner'
from auth.users u
where not exists (select 1 from public.users_access)
  and u.email is not null
order by u.created_at
limit 1;

-- Give every already-confirmed company-domain user access.
select public.grant_domain_access(u.id)
from auth.users u
where u.email_confirmed_at is not null
order by u.created_at;
