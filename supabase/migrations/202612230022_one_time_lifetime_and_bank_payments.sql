-- ============================================================================
-- Migration 0022: Flexible Billing Cycles (Monthly · Annual · One-Time Lifetime)
--                 + Direct Bank / PesaLink Transfer Rail (Web-Only Billing)
-- ============================================================================
-- Authoritative Kenyan Pricing (enforced server-side in PostgreSQL triggers):
--   • Monthly  (30 days):    KSh   100 (1 role) | KSh   150 (2 roles) | KSh   200 (all 3)
--   • Annual   (365 days):   KSh 1,000 (1 role) | KSh 1,500 (2 roles) | KSh 2,000 (all 3) [2 mo free]
--   • Lifetime (permanent):  KSh 2,500 (1 role) | KSh 3,500 (2 roles) | KSh 4,500 (all 3)
--     └─ Fair upgrade: existing Lifetime owners pay only +KSh 1,000 per newly added dashboard
--
-- Payment Channels (browser-only /billing; Android app stays 100% consumption-only):
--   • 'mpesa_paybill'  (Safaricom Lipa na M-Pesa Paybill — OLERAIRANCHLY)
--   • 'bank_pesalink'  (Direct Kenyan Bank / PesaLink transfer with KRA eTIMS trail)
--
-- 100% Idempotent: safe to re-run cleanly in Supabase SQL Editor.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. EXTEND dashboard_entitlements WITH PERMANENT LIFETIME SUPPORT
-- ----------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.dashboard_entitlements') is not null then
    alter table public.dashboard_entitlements
      add column if not exists is_lifetime boolean not null default false,
      add column if not exists billing_cycle text not null default 'monthly';

    alter table public.dashboard_entitlements
      drop constraint if exists dashboard_entitlements_billing_cycle_check;
    alter table public.dashboard_entitlements
      add constraint dashboard_entitlements_billing_cycle_check
      check (billing_cycle in ('monthly', 'annual', 'lifetime')) not valid;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 2. EXTEND subscription_payment_claims FOR ANNUAL, LIFETIME & BANK/PESALINK
-- ----------------------------------------------------------------------------
do $$
declare
  v_con record;
begin
  if to_regclass('public.subscription_payment_claims') is not null then
    alter table public.subscription_payment_claims
      add column if not exists billing_cycle text not null default 'monthly';

    -- Drop legacy check constraints on columns whose ranges are expanding
    for v_con in
      select conname
      from pg_constraint
      where conrelid = 'public.subscription_payment_claims'::regclass
        and contype = 'c'
        and (
          pg_get_constraintdef(oid) ilike '%payment_channel%'
          or pg_get_constraintdef(oid) ilike '%period_days%'
          or pg_get_constraintdef(oid) ilike '%amount_ksh%'
          or pg_get_constraintdef(oid) ilike '%mpesa_receipt%'
          or pg_get_constraintdef(oid) ilike '%payer_phone%'
          or pg_get_constraintdef(oid) ilike '%billing_cycle%'
        )
    loop
      execute format('alter table public.subscription_payment_claims drop constraint if exists %I', v_con.conname);
    end loop;

    alter table public.subscription_payment_claims
      add constraint subscription_payment_claims_billing_cycle_check
        check (billing_cycle in ('monthly', 'annual', 'lifetime')) not valid,
      add constraint subscription_payment_claims_channel_check
        check (payment_channel in ('mpesa_paybill', 'bank_pesalink')) not valid,
      add constraint subscription_payment_claims_period_days_check
        check (period_days between 1 and 36500) not valid,
      add constraint subscription_payment_claims_amount_ksh_check
        check (amount_ksh >= 100) not valid,
      add constraint subscription_payment_claims_receipt_len_check
        check (char_length(trim(mpesa_receipt)) between 6 and 32) not valid,
      add constraint subscription_payment_claims_payer_len_check
        check (char_length(trim(payer_phone)) between 4 and 60) not valid;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 3. AUTHORITATIVE SERVER-SIDE PRICING & CYCLE GUARD TRIGGER
--    Prevents any client from forging Lifetime/Annual access at a Monthly price
-- ----------------------------------------------------------------------------
create or replace function public.guard_subscription_claim_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_clean_roles text[];
  v_role_count integer;
  v_cycle text;
  v_channel text;
  v_existing_lifetime_roles text[];
  v_has_all_lifetime boolean := false;
  v_new_lifetime_count integer := 0;
begin
  new.mpesa_receipt := upper(regexp_replace(trim(coalesce(new.mpesa_receipt, '')), '\s+', '', 'g'));
  new.account_reference := upper(trim(coalesce(new.account_reference, '')));
  new.payer_phone := trim(coalesce(new.payer_phone, ''));

  v_cycle := lower(trim(coalesce(new.billing_cycle, 'monthly')));
  if v_cycle not in ('monthly', 'annual', 'lifetime') then
    raise exception 'Invalid billing cycle selected';
  end if;
  new.billing_cycle := v_cycle;

  v_channel := lower(trim(coalesce(new.payment_channel, 'mpesa_paybill')));
  if v_channel not in ('mpesa_paybill', 'bank_pesalink') then
    raise exception 'Invalid payment channel selected';
  end if;
  new.payment_channel := v_channel;

  select array_agg(distinct r order by r)
  into v_clean_roles
  from unnest(coalesce(new.selected_roles, array['farmer']::text[])) as r
  where r in ('farmer', 'veterinarian', 'agro-chemist');

  v_role_count := coalesce(cardinality(v_clean_roles), 0);
  if v_role_count < 1 then
    raise exception 'At least one valid workspace role must be selected';
  end if;

  new.selected_roles := v_clean_roles;

  if coalesce(auth.role(), '') <> 'service_role'
     and session_user not in ('postgres', 'supabase_admin') then
    new.status := 'pending_verification';
    new.verified_at := null;
    new.kra_etims_invoice_no := null;

    if v_cycle = 'monthly' then
      new.period_days := 30;
      new.amount_ksh := 100 + ((v_role_count - 1) * 50);
    elsif v_cycle = 'annual' then
      new.period_days := 365;
      new.amount_ksh := 1000 + ((v_role_count - 1) * 500);
    else
      -- One-Time Lifetime Founding License (permanent)
      new.period_days := 36500;

      select
        coalesce(bool_or(role = 'all'), false),
        coalesce(array_agg(distinct role) filter (where role in ('farmer', 'veterinarian', 'agro-chemist')), array[]::text[])
      into v_has_all_lifetime, v_existing_lifetime_roles
      from public.dashboard_entitlements
      where owner_id = new.owner_id
        and status = 'active'
        and is_lifetime = true;

      if v_has_all_lifetime then
        raise exception 'Your account already has permanent Lifetime access to all 3 dashboards.';
      end if;

      if coalesce(cardinality(v_existing_lifetime_roles), 0) > 0 then
        -- Fair upgrade: only charge +KSh 1,000 per newly added Lifetime dashboard
        select count(*)
        into v_new_lifetime_count
        from unnest(v_clean_roles) as r
        where not (r = any(v_existing_lifetime_roles));

        if v_new_lifetime_count < 1 then
          raise exception 'All selected workspaces already have permanent Lifetime access on your account.';
        end if;

        new.amount_ksh := v_new_lifetime_count * 1000;
      else
        new.amount_ksh := 2500 + ((v_role_count - 1) * 1000);
      end if;
    end if;
  end if;

  return new;
end;
$$;

do $$
begin
  if to_regclass('public.subscription_payment_claims') is not null then
    drop trigger if exists tr_guard_subscription_claim_insert on public.subscription_payment_claims;
    create trigger tr_guard_subscription_claim_insert
      before insert on public.subscription_payment_claims
      for each row execute function public.guard_subscription_claim_insert();
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 4. UPGRADE approve_paybill_subscription_claim() FOR ANNUAL & LIFETIME
--    (Strictly restricted to service_role / postgres admin)
-- ----------------------------------------------------------------------------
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
  v_existing_lifetime boolean;
  v_new_until timestamptz;
  v_latest_until timestamptz;
  v_is_lifetime boolean := false;
  v_lifetime_sentinel constant timestamptz := '9999-12-31T23:59:59Z'::timestamptz;
  v_owned_lifetime_count integer := 0;
begin
  -- Verify server/admin caller (never current_user, which is always owner inside SECURITY DEFINER)
  if (coalesce(auth.role(), '') <> 'service_role' or auth.uid() is not null)
     and session_user not in ('postgres', 'supabase_admin') then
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

  v_is_lifetime := coalesce(v_claim.billing_cycle, 'monthly') = 'lifetime' or v_claim.period_days >= 36500;

  if coalesce(cardinality(v_claim.selected_roles), 0) >= 3 then
    v_target_roles := array['all']::text[];
  else
    v_target_roles := v_claim.selected_roles;
  end if;

  foreach v_role in array v_target_roles loop
    select access_until, coalesce(is_lifetime, false)
    into v_existing_until, v_existing_lifetime
    from public.dashboard_entitlements
    where owner_id = v_claim.owner_id
      and role = v_role
      and status = 'active'
    limit 1;

    if v_is_lifetime or coalesce(v_existing_lifetime, false) then
      v_new_until := v_lifetime_sentinel;
    else
      v_new_until := greatest(coalesce(v_existing_until, now()), now()) + make_interval(days => v_claim.period_days);
    end if;

    v_latest_until := greatest(coalesce(v_latest_until, v_new_until), v_new_until);

    insert into public.dashboard_entitlements (
      owner_id, role, status, platform, play_order_id, auto_renewing, access_until, is_lifetime, billing_cycle
    )
    values (
      v_claim.owner_id,
      v_role,
      'active',
      'web',
      v_claim.mpesa_receipt,
      false,
      v_new_until,
      v_is_lifetime,
      coalesce(v_claim.billing_cycle, 'monthly')
    )
    on conflict (owner_id, role) do update
      set status = 'active',
          platform = 'web',
          play_order_id = excluded.play_order_id,
          is_lifetime = (public.dashboard_entitlements.is_lifetime or excluded.is_lifetime),
          billing_cycle = case
            when public.dashboard_entitlements.is_lifetime or excluded.is_lifetime then 'lifetime'
            else excluded.billing_cycle
          end,
          access_until = case
            when public.dashboard_entitlements.is_lifetime or excluded.is_lifetime then v_lifetime_sentinel
            else greatest(coalesce(public.dashboard_entitlements.access_until, excluded.access_until), excluded.access_until)
          end;
  end loop;

  -- If the user has now accumulated Lifetime access across all 3 roles individually, consolidate 'all'
  if v_is_lifetime then
    select count(distinct role)
    into v_owned_lifetime_count
    from public.dashboard_entitlements
    where owner_id = v_claim.owner_id
      and status = 'active'
      and is_lifetime = true
      and role in ('farmer', 'veterinarian', 'agro-chemist');

    if v_owned_lifetime_count >= 3 then
      insert into public.dashboard_entitlements (
        owner_id, role, status, platform, play_order_id, auto_renewing, access_until, is_lifetime, billing_cycle
      )
      values (
        v_claim.owner_id, 'all', 'active', 'web', v_claim.mpesa_receipt, false, v_lifetime_sentinel, true, 'lifetime'
      )
      on conflict (owner_id, role) do update
        set status = 'active',
            is_lifetime = true,
            billing_cycle = 'lifetime',
            access_until = v_lifetime_sentinel;
    end if;
  end if;

  update public.subscription_payment_claims
  set status = 'verified',
      kra_etims_invoice_no = nullif(trim(coalesce(p_etims_invoice, '')), ''),
      verified_at = now()
  where id = v_claim.id;

  return jsonb_build_object(
    'ok', true,
    'claimId', v_claim.id,
    'ownerId', v_claim.owner_id,
    'billingCycle', coalesce(v_claim.billing_cycle, 'monthly'),
    'isLifetime', v_is_lifetime,
    'unlockedRoles', v_target_roles,
    'accessUntil', case when v_is_lifetime then null else v_latest_until end
  );
end;
$$;

revoke all on function public.approve_paybill_subscription_claim(uuid, text) from public, anon, authenticated;
grant execute on function public.approve_paybill_subscription_claim(uuid, text) to service_role;

-- ----------------------------------------------------------------------------
-- 5. UPGRADE get_dashboard_access() TO RETURN PERMANENT 'lifetime' REASON
--    (Preserves H3 anti-trial-reset check from Migration 0021)
-- ----------------------------------------------------------------------------
create or replace function public.get_dashboard_access(p_role text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
stable
as $$
declare
  v_user_id uuid := auth.uid();
  v_created_at timestamptz;
  v_email text;
  v_entitlement public.dashboard_entitlements%rowtype;
  v_trial_until timestamptz;
  v_prior_trial_expired boolean := false;
begin
  if v_user_id is null then
    return jsonb_build_object('allowed', false, 'reason', 'unauthenticated');
  end if;

  if p_role not in ('farmer', 'veterinarian', 'agro-chemist') then
    return jsonb_build_object('allowed', false, 'reason', 'invalid_role');
  end if;

  select created_at, email into v_created_at, v_email
  from auth.users
  where id = v_user_id;

  select * into v_entitlement
  from public.dashboard_entitlements
  where owner_id = v_user_id
    and role in ('all', p_role)
    and status = 'active'
    and (
      coalesce(is_lifetime, false) = true
      or (access_until is not null and access_until >= now())
    )
  order by coalesce(is_lifetime, false) desc, access_until desc nulls last
  limit 1;

  if v_entitlement.owner_id is not null then
    if coalesce(v_entitlement.is_lifetime, false) = true then
      return jsonb_build_object(
        'allowed', true,
        'reason', 'lifetime',
        'isLifetime', true,
        'accessUntil', null
      );
    end if;

    return jsonb_build_object(
      'allowed', true,
      'reason', 'paid',
      'isLifetime', false,
      'accessUntil', v_entitlement.access_until
    );
  end if;

  -- Check if this email already consumed a prior trial before deleting and re-registering
  if v_email is not null and to_regclass('public.account_deletion_requests') is not null then
    select exists (
      select 1
      from public.account_deletion_requests
      where lower(email) = lower(v_email)
        and requested_at < v_created_at
    ) into v_prior_trial_expired;
  end if;

  v_trial_until := case
    when v_prior_trial_expired then v_created_at
    else v_created_at + interval '7 days'
  end;

  if v_trial_until > now() then
    return jsonb_build_object(
      'allowed', true,
      'reason', 'grace',
      'isLifetime', false,
      'accessUntil', v_trial_until
    );
  end if;

  return jsonb_build_object(
    'allowed', false,
    'reason', 'payment_required',
    'isLifetime', false,
    'accessUntil', v_trial_until
  );
end;
$$;

revoke all on function public.get_dashboard_access(text) from public, anon;
grant execute on function public.get_dashboard_access(text) to authenticated;
