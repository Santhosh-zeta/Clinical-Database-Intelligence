-- IntelliCare on Supabase — foundation: tenants, people, roles.
-- Every tenant-owned row carries organization_id; access is enforced with RLS (see *_rls.sql).

create extension if not exists pgcrypto with schema extensions;

-- All of IntelliCare lives in its own schema, so it can share a Supabase project with
-- other apps. Expose it to the Data API: add "intellicare" to the exposed schemas
-- (see supabase/README.md). Never drop or replace other apps' schemas.
create schema if not exists intellicare;
grant usage on schema intellicare to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type intellicare.app_role as enum ('admin', 'doctor', 'nurse', 'head_nurse', 'lab_tech', 'receptionist', 'patient');
create type intellicare.org_type as enum ('hospital', 'clinic', 'diagnostic_center');
create type intellicare.org_plan as enum ('starter', 'growth', 'enterprise');

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------
create or replace function intellicare.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Organizations (tenants)
-- ---------------------------------------------------------------------------
create table intellicare.organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 120),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
  type        intellicare.org_type not null default 'hospital',
  plan        intellicare.org_plan not null default 'starter',
  logo_url    text,
  timezone    text not null default 'Asia/Kolkata',
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger organizations_updated_at before update on intellicare.organizations
  for each row execute function intellicare.set_updated_at();

create table intellicare.organization_settings (
  organization_id        uuid primary key references intellicare.organizations(id) on delete cascade,
  -- NEWS2 escalation thresholds
  ews_high_threshold     smallint not null default 5 check (ews_high_threshold between 1 and 20),
  ews_urgent_threshold   smallint not null default 7 check (ews_urgent_threshold between 1 and 20),
  alert_cooldown_minutes smallint not null default 15 check (alert_cooldown_minutes between 1 and 240),
  response_window_minutes smallint not null default 15 check (response_window_minutes between 1 and 240),
  -- Hard limits that raise a THRESHOLD alert
  hr_min        smallint not null default 45,
  hr_max        smallint not null default 130,
  sbp_min       smallint not null default 90,
  sbp_max       smallint not null default 180,
  spo2_min      numeric(5,2) not null default 92,
  temp_min      numeric(4,1) not null default 35.5,
  temp_max      numeric(4,1) not null default 38.5,
  rr_min        smallint not null default 8,
  rr_max        smallint not null default 25,
  -- Billing
  currency      text not null default 'INR' check (char_length(currency) = 3),
  tax_rate      numeric(5,2) not null default 0 check (tax_rate between 0 and 100),
  updated_at    timestamptz not null default now()
);
create trigger organization_settings_updated_at before update on intellicare.organization_settings
  for each row execute function intellicare.set_updated_at();

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user)
-- ---------------------------------------------------------------------------
create table intellicare.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text,
  full_name   text,
  avatar_url  text,
  phone       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger profiles_updated_at before update on intellicare.profiles
  for each row execute function intellicare.set_updated_at();

-- Sign-in (auth.users) can be shared with other apps in the same project, so a profile
-- is only made here for users who signed up through IntelliCare. Anyone else gets one
-- the first time they use IntelliCare (intellicare.ensure_profile, called on sign-in).
create or replace function intellicare.upsert_profile_from_auth(u auth.users)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into intellicare.profiles (id, email, full_name, avatar_url)
  values (
    u.id,
    u.email,
    coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', split_part(u.email, '@', 1)),
    u.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
$$;

create or replace function intellicare.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.raw_user_meta_data ->> 'app' = 'intellicare' then
    perform intellicare.upsert_profile_from_auth(new);
  end if;
  return new;
end;
$$;

create trigger intellicare_on_auth_user_created
  after insert on auth.users
  for each row execute function intellicare.handle_new_user();

create or replace function intellicare.ensure_profile()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  u auth.users;
begin
  if auth.uid() is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if exists (select 1 from intellicare.profiles where id = auth.uid()) then return; end if;
  select * into u from auth.users where id = auth.uid();
  if found then perform intellicare.upsert_profile_from_auth(u); end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Memberships & invitations
-- ---------------------------------------------------------------------------
create table intellicare.departments (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references intellicare.organizations(id) on delete cascade,
  name            text not null,
  description     text,
  created_at      timestamptz not null default now(),
  unique (organization_id, name)
);

create table intellicare.memberships (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references intellicare.organizations(id) on delete cascade,
  user_id         uuid not null references intellicare.profiles(id) on delete cascade,
  role            intellicare.app_role not null,
  title           text,             -- e.g. "Consultant Cardiologist"
  department_id   uuid references intellicare.departments(id) on delete set null,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index memberships_user_idx on intellicare.memberships (user_id) where is_active;
create trigger memberships_updated_at before update on intellicare.memberships
  for each row execute function intellicare.set_updated_at();

create table intellicare.invitations (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references intellicare.organizations(id) on delete cascade,
  email           text not null check (email = lower(email) and position('@' in email) > 1),
  role            intellicare.app_role not null,
  title           text,
  patient_id      uuid,             -- set for patient-portal invites (FK added in clinical migration)
  invited_by      uuid references intellicare.profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null default now() + interval '14 days',
  accepted_at     timestamptz
);
create unique index invitations_open_unique on intellicare.invitations (organization_id, email) where accepted_at is null;
create index invitations_email_idx on intellicare.invitations (email) where accepted_at is null;

-- ---------------------------------------------------------------------------
-- Authorization helpers (SECURITY DEFINER so RLS policies can call them
-- without recursive policy evaluation on memberships).
-- ---------------------------------------------------------------------------
create or replace function intellicare.is_org_member(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from intellicare.memberships m
    where m.organization_id = org and m.user_id = (select auth.uid()) and m.is_active
  );
$$;

create or replace function intellicare.has_org_role(org uuid, roles intellicare.app_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from intellicare.memberships m
    where m.organization_id = org and m.user_id = (select auth.uid()) and m.is_active
      and m.role = any (roles)
  );
$$;

-- Any non-patient member of the organization.
create or replace function intellicare.is_org_staff(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from intellicare.memberships m
    where m.organization_id = org and m.user_id = (select auth.uid()) and m.is_active
      and m.role <> 'patient'
  );
$$;

-- Staff allowed to write clinical data.
create or replace function intellicare.is_clinician(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select intellicare.has_org_role(org, array['admin','doctor','nurse','head_nurse']::intellicare.app_role[]);
$$;

create or replace function intellicare.is_org_admin(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select intellicare.has_org_role(org, array['admin']::intellicare.app_role[]);
$$;

-- Do two users share an organization? Used to let colleagues see each other's profiles.
create or replace function intellicare.shares_org_with(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from intellicare.memberships a
    join intellicare.memberships b on b.organization_id = a.organization_id
    where a.user_id = (select auth.uid()) and a.is_active
      and b.user_id = other
  );
$$;
