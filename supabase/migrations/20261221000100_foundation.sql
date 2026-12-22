-- IntelliCare on Supabase — foundation: tenants, people, roles.
-- Every tenant-owned row carries organization_id; access is enforced with RLS (see *_rls.sql).

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('admin', 'doctor', 'nurse', 'head_nurse', 'lab_tech', 'receptionist', 'patient');
create type public.org_type as enum ('hospital', 'clinic', 'diagnostic_center');
create type public.org_plan as enum ('starter', 'growth', 'enterprise');

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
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
create table public.organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 120),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
  type        public.org_type not null default 'hospital',
  plan        public.org_plan not null default 'starter',
  logo_url    text,
  timezone    text not null default 'Asia/Kolkata',
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger organizations_updated_at before update on public.organizations
  for each row execute function public.set_updated_at();

create table public.organization_settings (
  organization_id        uuid primary key references public.organizations(id) on delete cascade,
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
create trigger organization_settings_updated_at before update on public.organization_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text,
  full_name   text,
  avatar_url  text,
  phone       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Memberships & invitations
-- ---------------------------------------------------------------------------
create table public.departments (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name            text not null,
  description     text,
  created_at      timestamptz not null default now(),
  unique (organization_id, name)
);

create table public.memberships (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  role            public.app_role not null,
  title           text,             -- e.g. "Consultant Cardiologist"
  department_id   uuid references public.departments(id) on delete set null,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id) where is_active;
create trigger memberships_updated_at before update on public.memberships
  for each row execute function public.set_updated_at();

create table public.invitations (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email           text not null check (email = lower(email) and position('@' in email) > 1),
  role            public.app_role not null,
  title           text,
  patient_id      uuid,             -- set for patient-portal invites (FK added in clinical migration)
  invited_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null default now() + interval '14 days',
  accepted_at     timestamptz
);
create unique index invitations_open_unique on public.invitations (organization_id, email) where accepted_at is null;
create index invitations_email_idx on public.invitations (email) where accepted_at is null;

-- ---------------------------------------------------------------------------
-- Authorization helpers (SECURITY DEFINER so RLS policies can call them
-- without recursive policy evaluation on memberships).
-- ---------------------------------------------------------------------------
create or replace function public.is_org_member(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.organization_id = org and m.user_id = (select auth.uid()) and m.is_active
  );
$$;

create or replace function public.has_org_role(org uuid, roles public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.organization_id = org and m.user_id = (select auth.uid()) and m.is_active
      and m.role = any (roles)
  );
$$;

-- Any non-patient member of the organization.
create or replace function public.is_org_staff(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.organization_id = org and m.user_id = (select auth.uid()) and m.is_active
      and m.role <> 'patient'
  );
$$;

-- Staff allowed to write clinical data.
create or replace function public.is_clinician(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_org_role(org, array['admin','doctor','nurse','head_nurse']::public.app_role[]);
$$;

create or replace function public.is_org_admin(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_org_role(org, array['admin']::public.app_role[]);
$$;

-- Do two users share an organization? Used to let colleagues see each other's profiles.
create or replace function public.shares_org_with(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships a
    join public.memberships b on b.organization_id = a.organization_id
    where a.user_id = (select auth.uid()) and a.is_active
      and b.user_id = other
  );
$$;
