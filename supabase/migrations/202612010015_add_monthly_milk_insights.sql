-- ============================================================================
-- OleraiRanchly: Monthly Milk Insights & Preferred Chart Period Migration
-- Target Schema: public
-- ============================================================================

-- 1. Persist the farmer's preferred milk chart period (daily, weekly, monthly, yearly)
alter table public.farmer_settings
  add column if not exists milk_chart_period text not null default 'daily'
  check (milk_chart_period in ('daily', 'weekly', 'monthly', 'yearly'));

-- 2. Monthly milk production summary view (inherits owner RLS from public.milk_records)
create or replace view public.farmer_monthly_milk_summary
with (security_invoker = true) as
select
  owner_id,
  to_char(date_trunc('month', recorded_on), 'YYYY-MM') as month_key,
  date_trunc('month', recorded_on)::date as month_start,
  round(sum(amount_litres)::numeric, 2) as total_litres,
  count(*)::integer as record_count,
  count(distinct animal_id)::integer as milking_animals_count,
  round(avg(amount_litres)::numeric, 2) as avg_litres_per_record
from public.milk_records
group by owner_id, date_trunc('month', recorded_on)
order by month_start desc;

grant select on public.farmer_monthly_milk_summary to authenticated;
