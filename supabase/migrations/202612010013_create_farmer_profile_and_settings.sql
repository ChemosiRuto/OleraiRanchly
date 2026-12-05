-- ============================================================================
-- OleraiRanchly: Farmer Profile & Workspace Settings Migration
-- Target Schema: public
-- Tables: farmer_profiles, farmer_settings
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. FARMER PROFILES TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.farmer_profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text not null default '',
  farm_name text not null default '',
  farm_location text not null default '',
  primary_species text not null default 'Cattle',
  farm_type text not null default 'Ranch' check (farm_type in ('Ranch', 'Small-scale')),
  bio text not null default '',
  photo_data_url text,
  farm_acreage text not null default '',
  paddock_count text not null default '',
  farming_experience text not null default '',
  farm_description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. FARMER SETTINGS TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.farmer_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  notifications jsonb not null default '{"vaccination": true, "market": true, "report": true, "weather": false}'::jsonb,
  language text not null default 'English' check (language in ('English', 'Kiswahili')),
  currency text not null default 'KSh' check (currency in ('KSh', 'USD', 'EUR')),
  units jsonb not null default '{"milk": "Litres", "weight": "Kilograms (kg)"}'::jsonb,
  appearance jsonb not null default '{"density": "Comfortable", "reduceMotion": false}'::jsonb,
  privacy jsonb not null default '{"publicProfile": true, "shareAggregate": false}'::jsonb,
  data_sharing boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. UPDATED_AT TRIGGERS
-- ----------------------------------------------------------------------------
create or replace function public.farmer_account_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists tr_farmer_profiles_updated_at on public.farmer_profiles;
create trigger tr_farmer_profiles_updated_at
  before update on public.farmer_profiles
  for each row execute function public.farmer_account_touch_updated_at();

drop trigger if exists tr_farmer_settings_updated_at on public.farmer_settings;
create trigger tr_farmer_settings_updated_at
  before update on public.farmer_settings
  for each row execute function public.farmer_account_touch_updated_at();

-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (STRICT OWNER-ONLY FOR AUTHENTICATED USERS)
-- ----------------------------------------------------------------------------
alter table public.farmer_profiles enable row level security;
alter table public.farmer_settings enable row level security;

-- Farmer Profiles policies
drop policy if exists "Farmer profiles select own" on public.farmer_profiles;
create policy "Farmer profiles select own"
  on public.farmer_profiles for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Farmer profiles insert own" on public.farmer_profiles;
create policy "Farmer profiles insert own"
  on public.farmer_profiles for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Farmer profiles update own" on public.farmer_profiles;
create policy "Farmer profiles update own"
  on public.farmer_profiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Farmer profiles delete own" on public.farmer_profiles;
create policy "Farmer profiles delete own"
  on public.farmer_profiles for delete to authenticated
  using (user_id = (select auth.uid()));

-- Farmer Settings policies
drop policy if exists "Farmer settings select own" on public.farmer_settings;
create policy "Farmer settings select own"
  on public.farmer_settings for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Farmer settings insert own" on public.farmer_settings;
create policy "Farmer settings insert own"
  on public.farmer_settings for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Farmer settings update own" on public.farmer_settings;
create policy "Farmer settings update own"
  on public.farmer_settings for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Farmer settings delete own" on public.farmer_settings;
create policy "Farmer settings delete own"
  on public.farmer_settings for delete to authenticated
  using (user_id = (select auth.uid()));

-- ----------------------------------------------------------------------------
-- 5. EXPLICIT DATA API GRANTS FOR AUTHENTICATED ROLE
-- ----------------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.farmer_profiles, public.farmer_settings to authenticated;
