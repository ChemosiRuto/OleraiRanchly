-- ============================================================================
-- Migration 202612120019: Farmer Expenses, Other Farm Income, Milk Pricing &
-- 3x Daily Milking (Morning / Midday / Evening) with strict Row-Level Security
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. UPGRADE public.milk_records FOR 3x DAILY SESSIONS + AUTO PRICE CALCULATION
-- ----------------------------------------------------------------------------
do $$
declare
  v_constraint text;
begin
  for v_constraint in
    select conname
    from pg_constraint
    where conrelid = 'public.milk_records'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%session%'
  loop
    execute format('alter table public.milk_records drop constraint if exists %I', v_constraint);
  end loop;
end $$;

alter table public.milk_records
  add constraint milk_records_session_v2_check
  check (session in ('Morning', 'Midday', 'Evening', 'Any'));

alter table public.milk_records
  add column if not exists price_per_litre_ksh numeric(10, 2)
    check (price_per_litre_ksh is null or price_per_litre_ksh >= 0),
  add column if not exists total_revenue_ksh numeric(12, 2)
    check (total_revenue_ksh is null or total_revenue_ksh >= 0),
  add column if not exists buyer_channel text not null default 'Cooperative';

create index if not exists milk_records_owner_recorded_on_idx
  on public.milk_records (owner_id, recorded_on desc);

-- ----------------------------------------------------------------------------
-- 2. FARMER MILK PRICING & PROFIT SETTINGS (1 ROW PER USER)
-- ----------------------------------------------------------------------------
create table if not exists public.farmer_milk_pricing_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  default_price_per_litre_ksh numeric(10, 2) not null default 55
    check (default_price_per_litre_ksh > 0 and default_price_per_litre_ksh <= 10000),
  default_buyer_channel text not null default 'Cooperative',
  daily_litres_target numeric(8, 2) not null default 40
    check (daily_litres_target >= 0),
  include_medicine_costs_in_expenses boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.farmer_milk_pricing_settings enable row level security;

drop policy if exists "Users can read own milk pricing settings" on public.farmer_milk_pricing_settings;
create policy "Users can read own milk pricing settings"
  on public.farmer_milk_pricing_settings for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own milk pricing settings" on public.farmer_milk_pricing_settings;
create policy "Users can insert own milk pricing settings"
  on public.farmer_milk_pricing_settings for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own milk pricing settings" on public.farmer_milk_pricing_settings;
create policy "Users can update own milk pricing settings"
  on public.farmer_milk_pricing_settings for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own milk pricing settings" on public.farmer_milk_pricing_settings;
create policy "Users can delete own milk pricing settings"
  on public.farmer_milk_pricing_settings for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.farmer_milk_pricing_settings to authenticated;

-- ----------------------------------------------------------------------------
-- 3. FARMER EXPENSES LEDGER
-- ----------------------------------------------------------------------------
create table if not exists public.farmer_expenses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  animal_id uuid references public.animals(id) on delete set null,
  expense_date date not null,
  category text not null check (
    category in (
      'Feed & Concentrates',
      'Hay & Silage',
      'Vet & Medicine',
      'Minerals & Salt',
      'Labor & Wages',
      'Breeding & AI',
      'Water & Utilities',
      'Transport & Delivery',
      'Equipment & Repairs',
      'Other'
    )
  ),
  title text not null check (length(btrim(title)) between 1 and 160),
  quantity numeric(10, 2) not null default 1 check (quantity > 0),
  unit_label text not null default 'unit',
  unit_cost_ksh numeric(12, 2) not null check (unit_cost_ksh >= 0),
  amount_ksh numeric(12, 2) not null check (amount_ksh >= 0),
  payment_method text not null default 'M-Pesa' check (
    payment_method in ('M-Pesa', 'Cash', 'Agro-Vet Credit', 'Co-op Deduction', 'Bank')
  ),
  vendor text,
  recurring text not null default 'none' check (recurring in ('none', 'weekly', 'monthly')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists farmer_expenses_owner_date_idx
  on public.farmer_expenses (owner_id, expense_date desc, created_at desc);

create index if not exists farmer_expenses_animal_idx
  on public.farmer_expenses (animal_id)
  where animal_id is not null;

alter table public.farmer_expenses enable row level security;

drop policy if exists "Users can read own farm expenses" on public.farmer_expenses;
create policy "Users can read own farm expenses"
  on public.farmer_expenses for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Users can insert own farm expenses" on public.farmer_expenses;
create policy "Users can insert own farm expenses"
  on public.farmer_expenses for insert to authenticated
  with check (
    (select auth.uid()) = owner_id
    and (
      animal_id is null
      or (select owner_id from public.animals where id = animal_id) = (select auth.uid())
    )
  );

drop policy if exists "Users can update own farm expenses" on public.farmer_expenses;
create policy "Users can update own farm expenses"
  on public.farmer_expenses for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and (
      animal_id is null
      or (select owner_id from public.animals where id = animal_id) = (select auth.uid())
    )
  );

drop policy if exists "Users can delete own farm expenses" on public.farmer_expenses;
create policy "Users can delete own farm expenses"
  on public.farmer_expenses for delete to authenticated
  using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.farmer_expenses to authenticated;

-- ----------------------------------------------------------------------------
-- 4. OTHER FARM INCOME LEDGER (Calf Sales, Manure, Hay, Co-op Bonuses)
-- ----------------------------------------------------------------------------
create table if not exists public.farmer_other_incomes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  animal_id uuid references public.animals(id) on delete set null,
  income_date date not null,
  category text not null check (
    category in (
      'Livestock / Calf Sale',
      'Manure & Biogas',
      'Hay / Silage Sale',
      'Co-op Bonus / Dividend',
      'Other Farm Income'
    )
  ),
  title text not null check (length(btrim(title)) between 1 and 160),
  amount_ksh numeric(12, 2) not null check (amount_ksh > 0),
  payment_method text not null default 'M-Pesa' check (
    payment_method in ('M-Pesa', 'Cash', 'Agro-Vet Credit', 'Co-op Deduction', 'Bank')
  ),
  buyer_name text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists farmer_other_incomes_owner_date_idx
  on public.farmer_other_incomes (owner_id, income_date desc, created_at desc);

create index if not exists farmer_other_incomes_animal_idx
  on public.farmer_other_incomes (animal_id)
  where animal_id is not null;

alter table public.farmer_other_incomes enable row level security;

drop policy if exists "Users can read own farm incomes" on public.farmer_other_incomes;
create policy "Users can read own farm incomes"
  on public.farmer_other_incomes for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Users can insert own farm incomes" on public.farmer_other_incomes;
create policy "Users can insert own farm incomes"
  on public.farmer_other_incomes for insert to authenticated
  with check (
    (select auth.uid()) = owner_id
    and (
      animal_id is null
      or (select owner_id from public.animals where id = animal_id) = (select auth.uid())
    )
  );

drop policy if exists "Users can update own farm incomes" on public.farmer_other_incomes;
create policy "Users can update own farm incomes"
  on public.farmer_other_incomes for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and (
      animal_id is null
      or (select owner_id from public.animals where id = animal_id) = (select auth.uid())
    )
  );

drop policy if exists "Users can delete own farm incomes" on public.farmer_other_incomes;
create policy "Users can delete own farm incomes"
  on public.farmer_other_incomes for delete to authenticated
  using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.farmer_other_incomes to authenticated;

-- ----------------------------------------------------------------------------
-- 5. EXTEND delete_my_account_data() RPC FOR GOOGLE PLAY DATA SAFETY COMPLIANCE
-- ----------------------------------------------------------------------------
create or replace function public.delete_my_account_data(p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select email into v_email from auth.users where id = v_user_id;

  -- Purge farmer records, financial ledgers & community content
  delete from public.farmer_expenses where owner_id = v_user_id;
  delete from public.farmer_other_incomes where owner_id = v_user_id;
  delete from public.farmer_milk_pricing_settings where user_id = v_user_id;
  delete from public.milk_records where owner_id = v_user_id;
  delete from public.medicine_records where owner_id = v_user_id;
  delete from public.animals where owner_id = v_user_id;
  delete from public.marketplace_listings where owner_id = v_user_id;
  delete from public.farmer_weekly_reports where user_id = v_user_id;
  delete from public.farmer_profiles where user_id = v_user_id;
  delete from public.farmer_settings where user_id = v_user_id;
  delete from public.farmer_presence where user_id = v_user_id;

  delete from public.community_reply_upvotes where user_id = v_user_id;
  delete from public.community_post_upvotes where user_id = v_user_id;
  delete from public.community_replies where author_id = v_user_id;
  delete from public.community_posts where author_id = v_user_id;
  delete from public.community_event_rsvps where user_id = v_user_id;
  delete from public.community_events where created_by = v_user_id;
  delete from public.community_learning_guides where created_by = v_user_id;
  delete from public.community_group_members where user_id = v_user_id;
  delete from public.community_groups where created_by = v_user_id;
  delete from public.community_user_preferences where user_id = v_user_id;

  -- Purge veterinarian records
  delete from public.patients where owner_id = v_user_id;
  delete from public.veterinarian_profiles where owner_id = v_user_id;
  if v_email is not null then
    delete from public.vet_booking_slots where lower(vet_email) = lower(v_email);
    delete from public.vet_appointment_bookings
      where lower(vet_email) = lower(v_email) or lower(farmer_email) = lower(v_email);
    delete from public.vet_surveillance_logs where lower(vet_email) = lower(v_email);
  end if;

  -- Purge agro-chemist records
  delete from public.agro_chemist_dashboard_state where owner_id = v_user_id;
  delete from public.agro_chemist_profiles where user_id = v_user_id;
  delete from public.agro_chemist_settings where user_id = v_user_id;
  delete from public.agro_chemist_price_memory where owner_id = v_user_id;
  delete from public.agro_chemist_presence where seller_id = v_user_id;
  delete from public.agro_chemist_online_orders where farmer_id = v_user_id or seller_id = v_user_id;

  -- Purge moderation & profile records
  delete from public.user_blocks where blocker_id = v_user_id;
  delete from public.content_reports where reporter_id = v_user_id;
  delete from public.profiles where id = v_user_id;

  insert into public.account_deletion_requests (user_id, email, reason, source, status)
  values (v_user_id, coalesce(v_email, 'unknown'), nullif(trim(coalesce(p_reason, '')), ''), 'in_app', 'data_purged');

  return jsonb_build_object('ok', true, 'purged', true);
end;
$$;

revoke all on function public.delete_my_account_data(text) from public, anon;
grant execute on function public.delete_my_account_data(text) to authenticated;
