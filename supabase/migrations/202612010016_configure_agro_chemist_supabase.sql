-- ============================================================================
-- OleraiRanchly: Full Agro-Chemist Supabase Configuration Migration
-- Target Schema: public
-- Tables:
--   1. public.agro_chemist_profiles     (Structured shop profile & verification)
--   2. public.agro_chemist_settings     (Shop preferences, alerts & POS defaults)
--   3. public.agro_chemist_presence     (Cross-device shop Open/Online status)
--   4. public.farmer_presence           (Cross-device online farmer visibility)
--   5. public.agro_chemist_price_memory (Cross-device smart photo price memory)
-- Also ensures grants/triggers on public.agro_chemist_dashboard_state and
-- adds live presence tables to supabase_realtime publication.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. SHARED UPDATED_AT HELPER
-- ----------------------------------------------------------------------------
create or replace function public.agro_chemist_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Ensure dashboard state table also supports delete & updated_at trigger cleanly
drop trigger if exists tr_agro_chemist_dashboard_state_updated_at on public.agro_chemist_dashboard_state;
create trigger tr_agro_chemist_dashboard_state_updated_at
  before update on public.agro_chemist_dashboard_state
  for each row execute function public.agro_chemist_touch_updated_at();

drop policy if exists "Agro-chemists can delete their own dashboard state"
  on public.agro_chemist_dashboard_state;
create policy "Agro-chemists can delete their own dashboard state"
  on public.agro_chemist_dashboard_state for delete to authenticated
  using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.agro_chemist_dashboard_state to authenticated;

-- ----------------------------------------------------------------------------
-- 1. AGRO-CHEMIST PROFILES TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.agro_chemist_profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  owner_full_name text not null default '',
  shop_name text not null default 'Your Agro-Chemist Shop',
  kvmd_permit text not null default '',
  kra_pin text not null default '',
  phone text not null default '',
  county text not null default '',
  physical_location text not null default '',
  operating_hours text not null default '',
  shop_open boolean not null default true,
  verification_status text not null default 'Unverified'
    check (verification_status in ('Unverified', 'Pending Review', 'Verified')),
  verified_on text not null default 'Not verified',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists tr_agro_chemist_profiles_updated_at on public.agro_chemist_profiles;
create trigger tr_agro_chemist_profiles_updated_at
  before update on public.agro_chemist_profiles
  for each row execute function public.agro_chemist_touch_updated_at();

alter table public.agro_chemist_profiles enable row level security;

drop policy if exists "Agro-chemists can read their own profile" on public.agro_chemist_profiles;
create policy "Agro-chemists can read their own profile"
  on public.agro_chemist_profiles for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Agro-chemists can insert their own profile" on public.agro_chemist_profiles;
create policy "Agro-chemists can insert their own profile"
  on public.agro_chemist_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Agro-chemists can update their own profile" on public.agro_chemist_profiles;
create policy "Agro-chemists can update their own profile"
  on public.agro_chemist_profiles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Agro-chemists can delete their own profile" on public.agro_chemist_profiles;
create policy "Agro-chemists can delete their own profile"
  on public.agro_chemist_profiles for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 2. AGRO-CHEMIST SETTINGS TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.agro_chemist_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  new_order_alerts boolean not null default true,
  low_stock_alerts boolean not null default true,
  debt_reminders boolean not null default true,
  debt_overdue_days integer not null default 14 check (debt_overdue_days between 1 and 180),
  daily_summary_enabled boolean not null default false,
  default_delivery_fee_ksh integer not null default 150 check (default_delivery_fee_ksh >= 0),
  default_payment_method text not null default 'Cash'
    check (default_payment_method in ('Cash', 'M-Pesa', 'Credit', 'Bank Transfer')),
  auto_publish_new_products boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists tr_agro_chemist_settings_updated_at on public.agro_chemist_settings;
create trigger tr_agro_chemist_settings_updated_at
  before update on public.agro_chemist_settings
  for each row execute function public.agro_chemist_touch_updated_at();

alter table public.agro_chemist_settings enable row level security;

drop policy if exists "Agro-chemists can read their own settings" on public.agro_chemist_settings;
create policy "Agro-chemists can read their own settings"
  on public.agro_chemist_settings for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Agro-chemists can insert their own settings" on public.agro_chemist_settings;
create policy "Agro-chemists can insert their own settings"
  on public.agro_chemist_settings for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Agro-chemists can update their own settings" on public.agro_chemist_settings;
create policy "Agro-chemists can update their own settings"
  on public.agro_chemist_settings for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Agro-chemists can delete their own settings" on public.agro_chemist_settings;
create policy "Agro-chemists can delete their own settings"
  on public.agro_chemist_settings for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 3. CROSS-DEVICE AGRO-CHEMIST SHOP PRESENCE (READ BY AUTHENTICATED FARMERS)
-- ----------------------------------------------------------------------------
create table if not exists public.agro_chemist_presence (
  seller_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  shop_name text not null default '',
  permit text not null default '',
  county text not null default '',
  location text not null default '',
  phone text not null default '',
  email text not null default '',
  shop_open boolean not null default true,
  is_online boolean not null default true,
  last_seen_at timestamptz not null default now()
);

create index if not exists agro_chemist_presence_last_seen_idx
  on public.agro_chemist_presence (last_seen_at desc);

alter table public.agro_chemist_presence enable row level security;

drop policy if exists "Authenticated users can read agro-chemist shop presence"
  on public.agro_chemist_presence;
create policy "Authenticated users can read agro-chemist shop presence"
  on public.agro_chemist_presence for select to authenticated
  using (true);

drop policy if exists "Shop owners can upsert their own presence"
  on public.agro_chemist_presence;
create policy "Shop owners can upsert their own presence"
  on public.agro_chemist_presence for insert to authenticated
  with check ((select auth.uid()) = seller_id);

drop policy if exists "Shop owners can update their own presence"
  on public.agro_chemist_presence;
create policy "Shop owners can update their own presence"
  on public.agro_chemist_presence for update to authenticated
  using ((select auth.uid()) = seller_id)
  with check ((select auth.uid()) = seller_id);

drop policy if exists "Shop owners can delete their own presence"
  on public.agro_chemist_presence;
create policy "Shop owners can delete their own presence"
  on public.agro_chemist_presence for delete to authenticated
  using ((select auth.uid()) = seller_id);

-- ----------------------------------------------------------------------------
-- 4. CROSS-DEVICE FARMER PRESENCE (READ BY AUTHENTICATED AGRO-CHEMISTS)
-- ----------------------------------------------------------------------------
create table if not exists public.farmer_presence (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  email text not null default '',
  farmer_name text not null default '',
  farm_name text not null default '',
  county text not null default '',
  active_section text not null default 'overview',
  is_online boolean not null default true,
  last_seen_at timestamptz not null default now()
);

create index if not exists farmer_presence_last_seen_idx
  on public.farmer_presence (last_seen_at desc);

alter table public.farmer_presence enable row level security;

drop policy if exists "Authenticated users can read online farmer presence"
  on public.farmer_presence;
create policy "Authenticated users can read online farmer presence"
  on public.farmer_presence for select to authenticated
  using (true);

drop policy if exists "Farmers can insert their own presence"
  on public.farmer_presence;
create policy "Farmers can insert their own presence"
  on public.farmer_presence for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Farmers can update their own presence"
  on public.farmer_presence;
create policy "Farmers can update their own presence"
  on public.farmer_presence for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Farmers can delete their own presence"
  on public.farmer_presence;
create policy "Farmers can delete their own presence"
  on public.farmer_presence for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
-- 5. SMART PRODUCT PRICE MEMORY (CROSS-DEVICE SYNC PER OWNER)
-- ----------------------------------------------------------------------------
create table if not exists public.agro_chemist_price_memory (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name_key text not null check (length(btrim(name_key)) between 1 and 160),
  image_hash text,
  file_name_key text,
  name text not null,
  agro_category text not null check (agro_category in ('Feed', 'Drugs', 'Supplements', 'Equipment')),
  farmer_category text not null default 'Other',
  emoji text not null default '📦',
  pack_size text,
  supplier text,
  target_species text,
  dosage_or_usage text,
  withdrawal_period text,
  description text,
  buy_price numeric(12, 2),
  sell_price numeric(12, 2) not null check (sell_price >= 0),
  negotiable boolean not null default false,
  min_negotiable_price numeric(12, 2),
  updated_at timestamptz not null default now(),
  primary key (owner_id, name_key)
);

create index if not exists agro_chemist_price_memory_owner_updated_idx
  on public.agro_chemist_price_memory (owner_id, updated_at desc);

drop trigger if exists tr_agro_chemist_price_memory_updated_at on public.agro_chemist_price_memory;
create trigger tr_agro_chemist_price_memory_updated_at
  before update on public.agro_chemist_price_memory
  for each row execute function public.agro_chemist_touch_updated_at();

alter table public.agro_chemist_price_memory enable row level security;

drop policy if exists "Owners can read their own price memory" on public.agro_chemist_price_memory;
create policy "Owners can read their own price memory"
  on public.agro_chemist_price_memory for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Owners can insert their own price memory" on public.agro_chemist_price_memory;
create policy "Owners can insert their own price memory"
  on public.agro_chemist_price_memory for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Owners can update their own price memory" on public.agro_chemist_price_memory;
create policy "Owners can update their own price memory"
  on public.agro_chemist_price_memory for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Owners can delete their own price memory" on public.agro_chemist_price_memory;
create policy "Owners can delete their own price memory"
  on public.agro_chemist_price_memory for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- ----------------------------------------------------------------------------
-- 6. EXPLICIT GRANTS & REALTIME PUBLICATION
-- ----------------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.agro_chemist_profiles,
  public.agro_chemist_settings,
  public.agro_chemist_presence,
  public.farmer_presence,
  public.agro_chemist_price_memory
to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'agro_chemist_presence'
    ) then
      alter publication supabase_realtime add table public.agro_chemist_presence;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'farmer_presence'
    ) then
      alter publication supabase_realtime add table public.farmer_presence;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'agro_chemist_profiles'
    ) then
      alter publication supabase_realtime add table public.agro_chemist_profiles;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'agro_chemist_settings'
    ) then
      alter publication supabase_realtime add table public.agro_chemist_settings;
    end if;
  end if;
end;
$$;
