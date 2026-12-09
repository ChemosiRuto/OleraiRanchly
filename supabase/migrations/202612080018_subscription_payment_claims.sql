-- ============================================================================
-- OleraiRanchly: Legitimate Web-Managed Subscription & M-Pesa Paybill Ledger
-- Tiered Kenyan Pricing:
--   • 1 Dashboard (Farmer, Veterinarian, or Agro-Vet): KSh 100 / month
--   • Each Additional Dashboard Add-on:               +KSh  50 / month
--   • 2 Dashboards: KSh 150 / month | All 3 Dashboards: KSh 200 / month
-- Supports Pre-Launch Observation, Per-Role Unlocking, KRA eTIMS Audit Trail,
-- and Automated Daraja Webhook Approval (Zero self-approval by clients)
-- ============================================================================

create table if not exists public.subscription_payment_claims (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  account_reference text not null check (char_length(trim(account_reference)) between 4 and 32),
  payment_channel text not null default 'mpesa_paybill' check (payment_channel in ('mpesa_paybill')),
  paybill_number text,
  selected_roles text[] not null default array['farmer']::text[]
    check (
      cardinality(selected_roles) between 1 and 3
      and selected_roles <@ array['farmer', 'veterinarian', 'agro-chemist']::text[]
    ),
  mpesa_receipt text not null check (char_length(trim(mpesa_receipt)) between 6 and 24),
  payer_phone text not null check (char_length(trim(payer_phone)) between 9 and 20),
  amount_ksh integer not null default 100 check (amount_ksh in (100, 150, 200) or amount_ksh >= 100),
  period_days integer not null default 30 check (period_days between 1 and 366),
  status text not null default 'pending_verification'
    check (status in ('pending_verification', 'verified', 'rejected')),
  kra_etims_invoice_no text,
  notes text check (notes is null or char_length(notes) <= 500),
  submitted_at timestamptz not null default now(),
  verified_at timestamptz
);

alter table public.subscription_payment_claims
  add column if not exists selected_roles text[] not null default array['farmer']::text[];

create unique index if not exists uq_subscription_payment_claims_receipt
  on public.subscription_payment_claims (upper(trim(mpesa_receipt)));

create index if not exists idx_subscription_payment_claims_owner
  on public.subscription_payment_claims (owner_id, submitted_at desc);

create index if not exists idx_subscription_payment_claims_status
  on public.subscription_payment_claims (status, submitted_at desc);

alter table public.subscription_payment_claims enable row level security;

drop policy if exists "Users can view own subscription claims" on public.subscription_payment_claims;
create policy "Users can view own subscription claims"
  on public.subscription_payment_claims for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Users can submit own pending subscription claims" on public.subscription_payment_claims;
create policy "Users can submit own pending subscription claims"
  on public.subscription_payment_claims for insert to authenticated
  with check (
    (select auth.uid()) = owner_id
    and status = 'pending_verification'
    and verified_at is null
    and kra_etims_invoice_no is null
  );

revoke all on table public.subscription_payment_claims from public, anon;
grant select, insert on table public.subscription_payment_claims to authenticated;

-- Guard trigger: normalize inputs, enforce authoritative tiered price (100 / 150 / 200),
-- and guarantee non-service_role clients can never spoof verified status.
create or replace function public.guard_subscription_claim_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean_roles text[];
  v_role_count integer;
begin
  new.mpesa_receipt := upper(trim(new.mpesa_receipt));
  new.account_reference := upper(trim(new.account_reference));
  new.payer_phone := trim(new.payer_phone);

  select array_agg(distinct r order by r)
  into v_clean_roles
  from unnest(coalesce(new.selected_roles, array['farmer']::text[])) as r
  where r in ('farmer', 'veterinarian', 'agro-chemist');

  v_role_count := coalesce(cardinality(v_clean_roles), 0);
  if v_role_count < 1 then
    raise exception 'At least one valid workspace role must be selected';
  end if;

  new.selected_roles := v_clean_roles;

  if current_user <> 'service_role' and coalesce((select auth.role()), '') <> 'service_role' then
    new.status := 'pending_verification';
    new.verified_at := null;
    new.kra_etims_invoice_no := null;
    new.period_days := 30;
    new.amount_ksh := 100 + ((v_role_count - 1) * 50);
  end if;

  return new;
end;
$$;

drop trigger if exists tr_guard_subscription_claim_insert on public.subscription_payment_claims;
create trigger tr_guard_subscription_claim_insert
  before insert on public.subscription_payment_claims
  for each row execute function public.guard_subscription_claim_insert();

-- Admin / Daraja Webhook RPC: Atomically verifies a Paybill payment claim,
-- logs the optional KRA eTIMS invoice reference, and activates ONLY the
-- purchased workspace role(s) (or unified 'all' when all 3 roles are paid at KSh 200).
create or replace function public.approve_paybill_subscription_claim(
  p_claim_id uuid,
  p_etims_invoice text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_claim public.subscription_payment_claims%rowtype;
  v_target_roles text[];
  v_role text;
  v_existing_until timestamptz;
  v_new_until timestamptz;
  v_latest_until timestamptz;
begin
  if current_user not in ('postgres', 'service_role')
     and coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'Only server webhook or database admin can approve subscription payments';
  end if;

  select * into v_claim
  from public.subscription_payment_claims
  where id = p_claim_id
  for update;

  if v_claim.id is null then
    raise exception 'Payment claim not found';
  end if;

  if v_claim.status = 'verified' then
    return jsonb_build_object('ok', true, 'alreadyVerified', true, 'claimId', v_claim.id);
  end if;

  if coalesce(cardinality(v_claim.selected_roles), 0) >= 3 then
    v_target_roles := array['all']::text[];
  else
    v_target_roles := v_claim.selected_roles;
  end if;

  foreach v_role in array v_target_roles loop
    select access_until into v_existing_until
    from public.dashboard_entitlements
    where owner_id = v_claim.owner_id
      and role = v_role
      and status = 'active'
    limit 1;

    v_new_until := greatest(coalesce(v_existing_until, now()), now()) + make_interval(days => v_claim.period_days);
    v_latest_until := greatest(coalesce(v_latest_until, v_new_until), v_new_until);

    insert into public.dashboard_entitlements (
      owner_id,
      role,
      status,
      platform,
      play_order_id,
      auto_renewing,
      access_until
    )
    values (
      v_claim.owner_id,
      v_role,
      'active',
      'web',
      v_claim.mpesa_receipt,
      false,
      v_new_until
    )
    on conflict (owner_id, role) do update
      set status = 'active',
          platform = 'web',
          play_order_id = excluded.play_order_id,
          access_until = excluded.access_until;
  end loop;

  update public.subscription_payment_claims
  set status = 'verified',
      kra_etims_invoice_no = nullif(trim(coalesce(p_etims_invoice, '')), ''),
      verified_at = now()
  where id = v_claim.id;

  return jsonb_build_object(
    'ok', true,
    'claimId', v_claim.id,
    'ownerId', v_claim.owner_id,
    'unlockedRoles', v_target_roles,
    'accessUntil', v_latest_until
  );
end;
$$;

revoke all on function public.approve_paybill_subscription_claim(uuid, text) from public, anon, authenticated;
grant execute on function public.approve_paybill_subscription_claim(uuid, text) to service_role;
