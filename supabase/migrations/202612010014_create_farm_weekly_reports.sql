-- ============================================================================
-- OleraiRanchly: Farmer Weekly Insight Reports Migration
-- Target Schema: public
-- Table: farmer_weekly_reports
-- ============================================================================

create extension if not exists "pgcrypto" schema extensions;

create table if not exists public.farmer_weekly_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recipient_email text not null,
  period_start date not null,
  period_end date not null,
  milk_total_litres numeric(10, 2) not null default 0 check (milk_total_litres >= 0),
  milk_record_count integer not null default 0 check (milk_record_count >= 0),
  week_change_pct integer,
  top_producer_name text,
  top_producer_litres numeric(10, 2),
  treatments_count integer not null default 0 check (treatments_count >= 0),
  healthy_pct integer not null default 0 check (healthy_pct between 0 and 100),
  herd_size integer not null default 0 check (herd_size >= 0),
  delivery_status text not null default 'saved' check (delivery_status in ('saved', 'sent', 'failed')),
  delivery_note text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_farmer_weekly_reports_user_created
  on public.farmer_weekly_reports (user_id, created_at desc);

alter table public.farmer_weekly_reports enable row level security;

drop policy if exists "Weekly reports select own" on public.farmer_weekly_reports;
create policy "Weekly reports select own"
  on public.farmer_weekly_reports for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Weekly reports insert own" on public.farmer_weekly_reports;
create policy "Weekly reports insert own"
  on public.farmer_weekly_reports for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Weekly reports delete own" on public.farmer_weekly_reports;
create policy "Weekly reports delete own"
  on public.farmer_weekly_reports for delete to authenticated
  using (user_id = (select auth.uid()));

grant usage on schema public to authenticated;
grant select, insert, delete on public.farmer_weekly_reports to authenticated;
