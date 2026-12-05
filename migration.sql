-- ============================================================================
-- OleraiRanchly: Veterinary Management Schema Migration
-- Target Schema: public
-- Tables: profiles, patients, consultations, follow_ups
-- ============================================================================

-- Ensure standard extensions exist
create extension if not exists "uuid-ossp" schema extensions;
create extension if not exists "pgcrypto" schema extensions;

-- ----------------------------------------------------------------------------
-- 1. PROFILES TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text,
  last_name text,
  full_name text,
  role text not null default 'Veterinarian',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. PATIENTS TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.patients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  name text not null,
  species text not null default 'Bovine',
  health_status text not null default 'Stable',
  needs_care boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. CONSULTATIONS TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.consultations (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid references public.patients(id) on delete cascade,
  status text not null default 'scheduled',
  fee numeric(10, 2) not null default 0.00,
  scheduled_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 4. FOLLOW_UPS TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid references public.patients(id) on delete cascade,
  due_date date not null default current_date,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- PERFORMANCE INDEXES
-- ----------------------------------------------------------------------------
create index if not exists idx_patients_owner_id on public.patients(owner_id);
create index if not exists idx_patients_needs_care on public.patients(needs_care);
create index if not exists idx_patients_health_status on public.patients(health_status);

create index if not exists idx_consultations_patient_id on public.consultations(patient_id);
create index if not exists idx_consultations_status on public.consultations(status);
create index if not exists idx_consultations_scheduled_at on public.consultations(scheduled_at);
create index if not exists idx_consultations_earnings on public.consultations(status, scheduled_at, fee);

create index if not exists idx_follow_ups_patient_id on public.follow_ups(patient_id);
create index if not exists idx_follow_ups_due_date_status on public.follow_ups(due_date, status);

-- ----------------------------------------------------------------------------
-- AUTOMATIC UPDATED_AT TRIGGER
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at_column()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists tr_profiles_updated_at on public.profiles;
create trigger tr_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at_column();

drop trigger if exists tr_patients_updated_at on public.patients;
create trigger tr_patients_updated_at
  before update on public.patients
  for each row execute function public.set_updated_at_column();

drop trigger if exists tr_consultations_updated_at on public.consultations;
create trigger tr_consultations_updated_at
  before update on public.consultations
  for each row execute function public.set_updated_at_column();

drop trigger if exists tr_follow_ups_updated_at on public.follow_ups;
create trigger tr_follow_ups_updated_at
  before update on public.follow_ups
  for each row execute function public.set_updated_at_column();

-- ----------------------------------------------------------------------------
-- AUTOMATIC PROFILE CREATION ON USER SIGNUP
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_first_name text;
  v_last_name text;
  v_full_name text;
begin
  v_first_name := nullif(btrim(coalesce(new.raw_user_meta_data->>'first_name', '')), '');
  v_last_name := nullif(btrim(coalesce(new.raw_user_meta_data->>'last_name', '')), '');
  v_full_name := nullif(
    btrim(
      coalesce(
        new.raw_user_meta_data->>'full_name',
        concat_ws(' ', v_first_name, v_last_name)
      )
    ),
    ''
  );

  insert into public.profiles (id, first_name, last_name, full_name, role)
  values (
    new.id,
    v_first_name,
    v_last_name,
    coalesce(v_full_name, new.email),
    coalesce(nullif(btrim(coalesce(new.raw_user_meta_data->>'role', '')), ''), 'Veterinarian')
  )
  on conflict (id) do update
    set
      first_name = coalesce(excluded.first_name, public.profiles.first_name),
      last_name = coalesce(excluded.last_name, public.profiles.last_name),
      full_name = coalesce(excluded.full_name, public.profiles.full_name),
      updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.patients enable row level security;
alter table public.consultations enable row level security;
alter table public.follow_ups enable row level security;

-- Profiles: Authenticated users can read all profiles and update their own profile
drop policy if exists "Profiles read access" on public.profiles;
create policy "Profiles read access"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "Profiles update self" on public.profiles;
create policy "Profiles update self"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "Profiles insert self" on public.profiles;
create policy "Profiles insert self"
  on public.profiles for insert
  to authenticated
  with check (id = (select auth.uid()));

-- Patients: Authenticated users can manage patients
drop policy if exists "Patients authenticated select" on public.patients;
create policy "Patients authenticated select"
  on public.patients for select
  to authenticated
  using (true);

drop policy if exists "Patients authenticated insert" on public.patients;
create policy "Patients authenticated insert"
  on public.patients for insert
  to authenticated
  with check (true);

drop policy if exists "Patients authenticated update" on public.patients;
create policy "Patients authenticated update"
  on public.patients for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Patients authenticated delete" on public.patients;
create policy "Patients authenticated delete"
  on public.patients for delete
  to authenticated
  using (true);

-- Consultations: Authenticated users can manage consultations
drop policy if exists "Consultations authenticated select" on public.consultations;
create policy "Consultations authenticated select"
  on public.consultations for select
  to authenticated
  using (true);

drop policy if exists "Consultations authenticated insert" on public.consultations;
create policy "Consultations authenticated insert"
  on public.consultations for insert
  to authenticated
  with check (true);

drop policy if exists "Consultations authenticated update" on public.consultations;
create policy "Consultations authenticated update"
  on public.consultations for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Consultations authenticated delete" on public.consultations;
create policy "Consultations authenticated delete"
  on public.consultations for delete
  to authenticated
  using (true);

-- Follow-Ups: Authenticated users can manage follow-ups
drop policy if exists "Follow-ups authenticated select" on public.follow_ups;
create policy "Follow-ups authenticated select"
  on public.follow_ups for select
  to authenticated
  using (true);

drop policy if exists "Follow-ups authenticated insert" on public.follow_ups;
create policy "Follow-ups authenticated insert"
  on public.follow_ups for insert
  to authenticated
  with check (true);

drop policy if exists "Follow-ups authenticated update" on public.follow_ups;
create policy "Follow-ups authenticated update"
  on public.follow_ups for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Follow-ups authenticated delete" on public.follow_ups;
create policy "Follow-ups authenticated delete"
  on public.follow_ups for delete
  to authenticated
  using (true);

-- ----------------------------------------------------------------------------
-- CRITICAL SECURITY REQUIREMENT: EXPLICIT GRANTS
-- ----------------------------------------------------------------------------
grant usage on schema public to postgres, anon, authenticated, service_role;
grant all on all tables in schema public to postgres, anon, authenticated, service_role;
grant all on all sequences in schema public to postgres, anon, authenticated, service_role;
grant all on all routines in schema public to postgres, anon, authenticated, service_role;

alter default privileges in schema public grant all on tables to postgres, anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to postgres, anon, authenticated, service_role;
alter default privileges in schema public grant all on routines to postgres, anon, authenticated, service_role;
