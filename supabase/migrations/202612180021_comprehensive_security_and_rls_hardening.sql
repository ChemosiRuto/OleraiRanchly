-- ============================================================================
-- Migration 0021: Comprehensive Security, Least-Privilege Grants & RLS Hardening
-- ============================================================================
-- Fixes:
--   C1: Revoke overly broad GRANT ALL & ALTER DEFAULT PRIVILEGES from authenticated
--       (restores column-level UPDATE on agro_chemist_online_orders and blocks TRUNCATE)
--   C2: Harden place_agro_chemist_order() (strict fulfilment, non-negative delivery fee,
--       positive total, private state buyPrice/minNegotiablePrice lookup, no self-service
--       online Credit abuse, farmer_id customer matching, allowlisted order_data)
--   C3: Fix dead SECURITY DEFINER authorization check in approve_paybill_subscription_claim()
--       and guard triggers (check session_user / auth.role() instead of current_user)
--   H3: Prevent infinite 7-day trial reset after account deletion + re-registration
--   H4: Prevent Verified Veterinarian impersonation and counter tampering in community_*
--   H5: Harden vet_appointment_bookings against cross-user booking injection & self-confirmation
--   H6: Enforce animal ownership on UPDATE for milk_records & medicine_records
--   H10: Stop trusting client user_metadata->>'role' and constrain profiles.role
--   M4: Fix search_path = public, pg_temp on SECURITY DEFINER and trigger functions
--   M5: Disallow orphan owner_id = NULL inserts on patients
--   M6: Cap JSONB/data-URL size on farmer_profiles.photo_data_url & marketplace_listings.attributes
--   L4: Guard agro_chemist_profiles.verified_on alongside verification_status
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. LEAST-PRIVILEGE GRANTS & DEFAULT PRIVILEGES (C1)
-- ----------------------------------------------------------------------------
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

alter default privileges in schema public revoke all on tables from public, anon, authenticated;
alter default privileges in schema public revoke all on sequences from public, anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;

grant usage on schema public to authenticated;

-- Grant strictly minimal DML privileges (never TRUNCATE/TRIGGER/REFERENCES) on active tables.
-- Uses dynamic loop so re-running is resilient across optional migrations.
do $$
declare
  v_rw_tables text[] := array[
    'animals',
    'milk_records',
    'medicine_records',
    'marketplace_listings',
    'agro_chemist_dashboard_state',
    'agro_chemist_profiles',
    'agro_chemist_settings',
    'agro_chemist_price_memory',
    'agro_chemist_presence',
    'farmer_presence',
    'farmer_profiles',
    'farmer_settings',
    'farmer_weekly_reports',
    'farmer_expenses',
    'farmer_other_incomes',
    'farmer_milk_pricing_settings',
    'patients',
    'consultations',
    'follow_ups',
    'vet_booking_slots',
    'vet_appointment_bookings',
    'vet_surveillance_logs',
    'community_posts',
    'community_replies',
    'community_events',
    'community_event_rsvps',
    'community_learning_guides',
    'community_groups',
    'community_group_members',
    'community_post_upvotes',
    'community_reply_upvotes',
    'community_user_preferences',
    'user_blocks'
  ];
  v_tbl text;
begin
  foreach v_tbl in array v_rw_tables loop
    if to_regclass('public.' || v_tbl) is not null then
      execute format('grant select, insert, update, delete on table public.%I to authenticated', v_tbl);
    end if;
  end loop;

  -- Veterinarian directory profiles: select, insert, update only (no client delete)
  if to_regclass('public.veterinarian_profiles') is not null then
    grant select, insert, update on table public.veterinarian_profiles to authenticated;
  end if;

  -- Content reports: select own + submit only (never edit or delete submitted abuse reports)
  if to_regclass('public.content_reports') is not null then
    grant select, insert on table public.content_reports to authenticated;
  end if;

  -- Column-restricted seller update on online orders (never overwrite order_data/farmer_id/order_id)
  if to_regclass('public.agro_chemist_online_orders') is not null then
    grant select on table public.agro_chemist_online_orders to authenticated;
    grant update (status, updated_at) on table public.agro_chemist_online_orders to authenticated;
  end if;

  -- Profiles: select, insert, update (role & created_at are locked by tr_guard_profiles_integrity so
  -- PostgREST .upsert() on id works cleanly without allowing client role escalation)
  if to_regclass('public.profiles') is not null then
    grant select, insert, update on table public.profiles to authenticated;
  end if;

  -- Entitlements: read-only for authenticated users (written exclusively via service_role RPCs)
  if to_regclass('public.dashboard_entitlements') is not null then
    grant select on table public.dashboard_entitlements to authenticated;
  end if;

  -- Payment claims: read + insert only (never self-update status or delete history)
  if to_regclass('public.subscription_payment_claims') is not null then
    grant select, insert on table public.subscription_payment_claims to authenticated;
  end if;

  -- Account deletion requests: read own + insert via RPC only
  if to_regclass('public.account_deletion_requests') is not null then
    grant select on table public.account_deletion_requests to authenticated;
  end if;
end $$;

grant usage, select on all sequences in schema public to authenticated;

-- Explicitly grant EXECUTE only on intended client-callable RPCs
do $$
begin
  if to_regprocedure('public.get_dashboard_access(text)') is not null then
    grant execute on function public.get_dashboard_access(text) to authenticated;
  end if;
  if to_regprocedure('public.place_agro_chemist_order(uuid,jsonb)') is not null then
    grant execute on function public.place_agro_chemist_order(uuid, jsonb) to authenticated;
  end if;
  if to_regprocedure('public.delete_my_account_data(text)') is not null then
    grant execute on function public.delete_my_account_data(text) to authenticated;
  end if;
  if to_regprocedure('public.restore_deleted_account()') is not null then
    grant execute on function public.restore_deleted_account() to authenticated;
  end if;
  if to_regprocedure('public.approve_paybill_subscription_claim(uuid,text)') is not null then
    revoke all on function public.approve_paybill_subscription_claim(uuid, text) from public, anon, authenticated;
    grant execute on function public.approve_paybill_subscription_claim(uuid, text) to service_role;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 2. HARDEN place_agro_chemist_order() (C2)
-- ----------------------------------------------------------------------------
create or replace function public.place_agro_chemist_order(
  p_seller_id uuid,
  p_order jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_farmer_id uuid := auth.uid();
  v_farmer_email text;
  v_order_id text;
  v_fulfilment text;
  v_item jsonb;
  v_product_id text;
  v_qty integer;
  v_listing_id uuid;
  v_attributes jsonb;
  v_product_string text;
  v_product jsonb;
  v_private_product jsonb;
  v_stock integer;
  v_sell_price numeric;
  v_buy_price numeric;
  v_offer numeric;
  v_discount numeric;
  v_min_price numeric;
  v_bulk_min integer;
  v_bulk_pct numeric;
  v_effective_price numeric;
  v_delivery_fee numeric := 0;
  v_expected_delivery_fee numeric := 0;
  v_subtotal numeric := 0;
  v_discount_total numeric := 0;
  v_order_total numeric;
  v_line_total numeric;
  v_cost numeric := 0;
  v_units integer := 0;
  v_items_text text := '';
  v_state jsonb;
  v_products jsonb;
  v_product_found boolean;
  v_sales jsonb;
  v_customers jsonb;
  v_customer jsonb;
  v_customer_id text;
  v_sale jsonb;
  v_payment text;
  v_status text := 'Pending';
  v_item_count integer := 0;
  v_clean_order jsonb;
  v_clean_items jsonb := '[]'::jsonb;
  v_date_iso text;
begin
  if v_farmer_id is null then
    raise exception 'Sign in before placing an order.';
  end if;
  if p_seller_id is null or jsonb_typeof(p_order) <> 'object' then
    raise exception 'The order details are invalid.';
  end if;
  if pg_column_size(p_order) > 32768 then
    raise exception 'The order payload is too large.';
  end if;

  v_order_id := left(btrim(coalesce(p_order->>'id', '')), 64);
  if length(v_order_id) = 0 then
    raise exception 'The order ID is required.';
  end if;

  v_fulfilment := btrim(coalesce(p_order->>'fulfilment', ''));
  if v_fulfilment not in ('delivery', 'pickup') then
    raise exception 'Choose either farm delivery or shop pickup.';
  end if;

  if jsonb_typeof(p_order->'items') <> 'array'
     or jsonb_array_length(p_order->'items') = 0
     or jsonb_array_length(p_order->'items') > 50 then
    raise exception 'Orders must contain between 1 and 50 items.';
  end if;

  if exists (
    select 1
    from public.agro_chemist_online_orders
    where seller_id = p_seller_id and order_id = v_order_id
  ) then
    raise exception 'This order has already been submitted.';
  end if;

  select email into v_farmer_email from auth.users where id = v_farmer_id;

  select state into v_state
  from public.agro_chemist_dashboard_state
  where owner_id = p_seller_id
  for update;
  if v_state is null then
    raise exception 'The shop is not ready to accept online orders.';
  end if;
  v_products := coalesce(v_state->'products', '[]'::jsonb);

  for v_item in select value from jsonb_array_elements(p_order->'items')
  loop
    v_item_count := v_item_count + 1;
    v_product_id := v_item->>'productId';
    v_qty := (v_item->>'qty')::integer;
    if v_product_id is null or v_qty is null or v_qty < 1 or v_qty > 10000 then
      raise exception 'An order item has invalid product or quantity details.';
    end if;

    select id, attributes into v_listing_id, v_attributes
    from public.marketplace_listings
    where owner_id = p_seller_id
      and status = 'Active'
      and attributes->>'source' = 'agro-chemist'
      and attributes->>'agro_product_id' = v_product_id
    for update;
    if v_listing_id is null then
      raise exception 'A selected product is no longer available.';
    end if;

    v_product_string := v_attributes->>'agro_product_data';
    if v_product_string is null then
      raise exception 'A selected product is missing its shop record.';
    end if;
    v_product := v_product_string::jsonb;

    -- Read authoritative stock, buyPrice, and minNegotiablePrice from seller private state
    select elem into v_private_product
    from jsonb_array_elements(v_products) as elem
    where elem->>'id' = v_product_id
    limit 1;
    if v_private_product is null then
      raise exception 'The shop inventory is out of sync. Contact the shop owner.';
    end if;

    v_stock := coalesce((v_private_product->>'stock')::integer, (v_product->>'stock')::integer, 0);
    v_sell_price := coalesce((v_private_product->>'sellPrice')::numeric, (v_product->>'sellPrice')::numeric, 0);
    v_buy_price := greatest(0, coalesce((v_private_product->>'buyPrice')::numeric, 0));
    if v_sell_price <= 0 then
      raise exception 'Invalid product price.';
    end if;
    if v_stock < v_qty then
      raise exception 'Not enough stock is available for %.', v_private_product->>'name';
    end if;
    if (v_item->>'unitPrice')::numeric <> v_sell_price then
      raise exception 'The price changed for %. Refresh the marketplace and try again.', v_private_product->>'name';
    end if;

    v_offer := nullif(v_item->>'offeredUnitPrice', '')::numeric;
    v_discount := coalesce((v_item->>'discountPct')::numeric, 0);
    if v_offer is not null then
      if coalesce((v_private_product->>'negotiable')::boolean, false) is false then
        raise exception 'Price negotiation is not enabled for %.', v_private_product->>'name';
      end if;
      v_min_price := greatest(
        v_buy_price,
        coalesce((v_private_product->>'minNegotiablePrice')::numeric, round(v_sell_price * 0.85))
      );
      if v_offer < v_min_price or v_offer >= v_sell_price then
        raise exception 'The negotiated price for % is outside the accepted range.', v_private_product->>'name';
      end if;
      v_effective_price := v_offer;
    elsif v_discount > 0 then
      v_bulk_min := coalesce((v_private_product->>'bulkMinQty')::integer, 0);
      v_bulk_pct := coalesce((v_private_product->>'bulkDiscountPct')::numeric, 0);
      if v_bulk_min < 1 or v_bulk_pct <> v_discount or v_qty < v_bulk_min or v_discount > 80 then
        raise exception 'The bulk discount for % is not valid.', v_private_product->>'name';
      end if;
      v_effective_price := round(v_sell_price * (1 - v_discount / 100));
    else
      v_effective_price := v_sell_price;
    end if;

    v_line_total := v_effective_price * v_qty;
    if (v_item->>'lineTotal')::numeric <> v_line_total or v_line_total <= 0 then
      raise exception 'The total changed for %. Refresh the marketplace and try again.', v_private_product->>'name';
    end if;

    if v_fulfilment = 'delivery' then
      if coalesce((v_private_product->>'deliveryAvailable')::boolean, true) is false then
        raise exception 'Farm delivery is not available for %.', v_private_product->>'name';
      end if;
      v_expected_delivery_fee := greatest(
        v_expected_delivery_fee,
        greatest(0, coalesce((v_private_product->>'deliveryFeeKsh')::numeric, 250))
      );
    end if;

    v_subtotal := v_subtotal + (v_sell_price * v_qty);
    v_discount_total := v_discount_total + ((v_sell_price - v_effective_price) * v_qty);
    v_cost := v_cost + (v_buy_price * v_qty);
    v_units := v_units + v_qty;
    v_items_text := concat_ws(' + ', nullif(v_items_text, ''), v_qty || 'x ' || (v_private_product->>'name'));

    v_clean_items := v_clean_items || jsonb_build_array(jsonb_build_object(
      'productId', v_product_id,
      'productName', coalesce(v_private_product->>'name', ''),
      'category', coalesce(v_private_product->>'category', 'Feed'),
      'qty', v_qty,
      'unitPrice', v_sell_price,
      'offeredUnitPrice', v_offer,
      'discountPct', v_discount,
      'lineTotal', v_line_total
    ));

    v_product := jsonb_set(v_product, '{stock}', to_jsonb(v_stock - v_qty), true);
    update public.marketplace_listings
    set attributes = jsonb_set(
      jsonb_set(v_attributes, '{stock_units}', to_jsonb(v_stock - v_qty), true),
      '{agro_product_data}',
      to_jsonb(v_product::text),
      true
    ), updated_at = now()
    where id = v_listing_id and owner_id = p_seller_id;

    v_product_found := false;
    select coalesce(
      jsonb_agg(
        case
          when product->>'id' = v_product_id then
            jsonb_set(
              jsonb_set(product, '{stock}', to_jsonb(v_stock - v_qty), true),
              '{unitsSold30d}',
              to_jsonb(coalesce((product->>'unitsSold30d')::integer, 0) + v_qty),
              true
            )
          else product
        end
      ),
      '[]'::jsonb
    ), bool_or(product->>'id' = v_product_id)
    into v_products, v_product_found
    from jsonb_array_elements(v_products) as product;
    if not coalesce(v_product_found, false) then
      raise exception 'The shop inventory is out of sync. Contact the shop owner.';
    end if;
  end loop;

  v_delivery_fee := coalesce((p_order->>'deliveryFee')::numeric, 0);
  if v_delivery_fee < 0 then
    raise exception 'Delivery fee cannot be negative.';
  end if;
  if v_fulfilment = 'delivery' and v_delivery_fee <> v_expected_delivery_fee then
    raise exception 'The delivery fee changed. Review the order and try again.';
  end if;
  if v_fulfilment = 'pickup' and v_delivery_fee <> 0 then
    raise exception 'Pickup orders cannot include a delivery fee.';
  end if;
  if (p_order->>'subtotal')::numeric <> v_subtotal
     or (p_order->>'discountTotal')::numeric <> v_discount_total then
    raise exception 'The order totals changed. Refresh the marketplace and try again.';
  end if;

  v_order_total := v_subtotal - v_discount_total + v_delivery_fee;
  if v_order_total <= 0 or (p_order->>'total')::numeric <> v_order_total then
    raise exception 'The order total is invalid.';
  end if;

  -- Disallow unapproved self-service Credit checkout online (prevents cross-user debt spoofing)
  v_payment := case p_order->>'paymentMethod'
    when 'M-Pesa' then 'M-Pesa'
    when 'Bank/Card' then 'Bank'
    else null
  end;
  if v_payment is null then
    raise exception 'Online orders must use M-Pesa or Bank/Card settlement.';
  end if;

  v_date_iso := coalesce(nullif(left(btrim(coalesce(p_order->>'dateIso', '')), 20), ''), to_char(now(), 'YYYY-MM-DD'));

  v_sale := jsonb_build_object(
    'id', v_order_id,
    'date', v_date_iso,
    'customer', left(coalesce(nullif(btrim(p_order->>'farmerName'), ''), 'Farmer'), 80) || ' (Online)',
    'items', left(v_items_text, 400),
    'total', v_order_total,
    'units', v_units,
    'cost', v_cost,
    'payment', v_payment,
    'etims', 'pending'
  );
  v_sales := jsonb_build_array(v_sale) || coalesce(v_state->'sales', '[]'::jsonb);
  v_customers := coalesce(v_state->'customers', '[]'::jsonb);

  -- Match existing customer strictly by verified auth.uid() (never spoofable phone/name)
  select customer into v_customer
  from jsonb_array_elements(v_customers) as customer
  where customer->>'farmerId' = v_farmer_id::text
  limit 1;

  if v_customer is null then
    v_customer_id := 'C' || lpad((jsonb_array_length(v_customers) + 1)::text, 3, '0');
    v_customers := jsonb_build_array(jsonb_build_object(
      'id', v_customer_id,
      'farmerId', v_farmer_id::text,
      'name', left(coalesce(nullif(btrim(p_order->>'farmerName'), ''), 'Farmer'), 80),
      'phone', left(coalesce(btrim(p_order->>'farmerPhone'), ''), 30),
      'location', left(coalesce(btrim(p_order->>'farmerCounty'), ''), 60) || ' (Online Marketplace)',
      'totalSpent', v_order_total,
      'orders', 1,
      'debt', 0,
      'joined', v_date_iso
    )) || v_customers;
  else
    v_customer_id := v_customer->>'id';
    select jsonb_agg(
      case
        when customer->>'id' = v_customer_id then
          customer || jsonb_build_object(
            'orders', coalesce((customer->>'orders')::integer, 0) + 1,
            'totalSpent', coalesce((customer->>'totalSpent')::numeric, 0) + v_order_total
          )
        else customer
      end
    )
    into v_customers
    from jsonb_array_elements(v_customers) as customer;
  end if;

  update public.agro_chemist_dashboard_state
  set state = jsonb_set(
    jsonb_set(
      jsonb_set(v_state, '{products}', v_products, true),
      '{sales}', v_sales, true
    ),
    '{customers}', v_customers, true
  ), updated_at = now()
  where owner_id = p_seller_id;

  -- Persist only allowlisted, validated fields
  v_clean_order := jsonb_build_object(
    'id', v_order_id,
    'dateIso', v_date_iso,
    'createdAt', now(),
    'sellerId', p_seller_id,
    'farmerId', v_farmer_id,
    'farmerName', left(coalesce(nullif(btrim(p_order->>'farmerName'), ''), 'Farmer'), 80),
    'farmerEmail', coalesce(v_farmer_email, ''),
    'farmerPhone', left(coalesce(btrim(p_order->>'farmerPhone'), ''), 30),
    'farmerCounty', left(coalesce(btrim(p_order->>'farmerCounty'), ''), 60),
    'shopName', left(coalesce(btrim(p_order->>'shopName'), ''), 100),
    'shopPhone', left(coalesce(btrim(p_order->>'shopPhone'), ''), 30),
    'shopCounty', left(coalesce(btrim(p_order->>'shopCounty'), ''), 60),
    'items', v_clean_items,
    'subtotal', v_subtotal,
    'discountTotal', v_discount_total,
    'deliveryFee', v_delivery_fee,
    'total', v_order_total,
    'fulfilment', v_fulfilment,
    'deliveryAddress', left(coalesce(btrim(p_order->>'deliveryAddress'), ''), 200),
    'paymentMethod', p_order->>'paymentMethod',
    'mpesaCode', nullif(left(btrim(coalesce(p_order->>'mpesaCode', '')), 32), ''),
    'notes', nullif(left(btrim(coalesce(p_order->>'notes', '')), 300), ''),
    'status', v_status,
    'etimsRef', null
  );

  insert into public.agro_chemist_online_orders (
    seller_id, order_id, farmer_id, order_data, status
  ) values (
    p_seller_id, v_order_id, v_farmer_id, v_clean_order, v_status
  );

  return v_clean_order;
end;
$$;

revoke all on function public.place_agro_chemist_order(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.place_agro_chemist_order(uuid, jsonb) to authenticated;

-- ----------------------------------------------------------------------------
-- 3. FIX SECURITY DEFINER AUTHORIZATION GUARDS (C3 & L4)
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
  v_new_until timestamptz;
  v_latest_until timestamptz;
begin
  -- Check session_user / auth.role() (never current_user, which is always postgres in SECURITY DEFINER)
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
      owner_id, role, status, platform, play_order_id, auto_renewing, access_until
    )
    values (
      v_claim.owner_id, v_role, 'active', 'web', v_claim.mpesa_receipt, false, v_new_until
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

create or replace function public.guard_agro_verification_status()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role'
     and session_user not in ('postgres', 'supabase_admin') then
    if tg_op = 'INSERT' then
      if new.verification_status = 'Verified' then
        new.verification_status := 'Pending Review';
      end if;
      new.verified_on := 'Not verified';
    elsif tg_op = 'UPDATE' then
      if new.verification_status = 'Verified' and old.verification_status <> 'Verified' then
        new.verification_status := old.verification_status;
      end if;
      new.verified_on := old.verified_on;
    end if;
  end if;
  return new;
end;
$$;

do $$
begin
  if to_regclass('public.agro_chemist_profiles') is not null then
    drop trigger if exists tr_guard_agro_verification_status on public.agro_chemist_profiles;
    create trigger tr_guard_agro_verification_status
      before insert or update on public.agro_chemist_profiles
      for each row execute function public.guard_agro_verification_status();
  end if;
end $$;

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
  new.mpesa_receipt := upper(regexp_replace(trim(coalesce(new.mpesa_receipt, '')), '\s+', '', 'g'));
  new.account_reference := upper(trim(coalesce(new.account_reference, '')));
  new.payer_phone := trim(coalesce(new.payer_phone, ''));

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
    new.period_days := 30;
    new.amount_ksh := 100 + ((v_role_count - 1) * 50);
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
-- 4. PREVENT INFINITE FREE-TRIAL RESET VIA DELETE + RE-REGISTER (H3)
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
    and access_until is not null
    and access_until >= now()
  order by access_until desc
  limit 1;

  if v_entitlement.owner_id is not null then
    return jsonb_build_object(
      'allowed', true,
      'reason', 'paid',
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
      'accessUntil', v_trial_until
    );
  end if;

  return jsonb_build_object(
    'allowed', false,
    'reason', 'payment_required',
    'accessUntil', v_trial_until
  );
end;
$$;

revoke all on function public.get_dashboard_access(text) from public, anon;
grant execute on function public.get_dashboard_access(text) to authenticated;

-- ----------------------------------------------------------------------------
-- 5. PREVENT VERIFIED VET IMPERSONATION & COUNTER TAMPERING IN COMMUNITY (H4)
-- ----------------------------------------------------------------------------
create or replace function public.guard_community_reply_integrity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_is_verified_vet boolean := false;
begin
  -- Allow nested counter sync triggers (pg_trigger_depth() > 1) such as sync_community_reply_upvotes()
  if pg_trigger_depth() <= 1
     and coalesce(auth.role(), '') <> 'service_role'
     and session_user not in ('postgres', 'supabase_admin') then
    -- Compute verified-vet status strictly server-side from active veterinarian_profiles
    if to_regclass('public.veterinarian_profiles') is not null then
      select exists (
        select 1
        from public.veterinarian_profiles vp
        where vp.owner_id = auth.uid()
          and coalesce(vp.is_available, false) = true
      ) into v_is_verified_vet;
    end if;

    new.is_verified_vet := v_is_verified_vet;
    if not v_is_verified_vet and lower(coalesce(new.author_role, '')) like '%vet%' then
      new.author_role := 'Farmer Member';
    end if;

    if tg_op = 'INSERT' then
      new.upvotes := 0;
    else
      new.upvotes := old.upvotes;
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.guard_community_counters()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- Trigger-managed aggregate columns cannot be forged directly by clients
  if pg_trigger_depth() <= 1
     and coalesce(auth.role(), '') <> 'service_role'
     and session_user not in ('postgres', 'supabase_admin') then
    if tg_table_name = 'community_posts' then
      if tg_op = 'INSERT' then
        new.upvotes := 0;
        new.has_vet_reply := false;
      else
        new.upvotes := old.upvotes;
        new.has_vet_reply := old.has_vet_reply;
      end if;
    elsif tg_table_name = 'community_events' then
      if tg_op = 'INSERT' then
        new.spots_used := 0;
      else
        new.spots_used := old.spots_used;
      end if;
    elsif tg_table_name = 'community_groups' then
      if tg_op = 'INSERT' then
        -- Starts at 0; creator auto-join into community_group_members increments it to 1 via trigger
        new.members_count := 0;
      else
        new.members_count := old.members_count;
      end if;
    end if;
  end if;
  return new;
end;
$$;

do $$
begin
  if to_regclass('public.community_replies') is not null then
    drop trigger if exists tr_guard_community_reply_integrity on public.community_replies;
    create trigger tr_guard_community_reply_integrity
      before insert or update on public.community_replies
      for each row execute function public.guard_community_reply_integrity();
  end if;
  if to_regclass('public.community_posts') is not null then
    drop trigger if exists tr_guard_community_posts_counters on public.community_posts;
    create trigger tr_guard_community_posts_counters
      before insert or update on public.community_posts
      for each row execute function public.guard_community_counters();
  end if;
  if to_regclass('public.community_events') is not null then
    drop trigger if exists tr_guard_community_events_counters on public.community_events;
    create trigger tr_guard_community_events_counters
      before insert or update on public.community_events
      for each row execute function public.guard_community_counters();
  end if;
  if to_regclass('public.community_groups') is not null then
    drop trigger if exists tr_guard_community_groups_counters on public.community_groups;
    create trigger tr_guard_community_groups_counters
      before insert or update on public.community_groups
      for each row execute function public.guard_community_counters();
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 6. HARDEN vet_appointment_bookings AGAINST CROSS-USER INJECTION (H5)
-- ----------------------------------------------------------------------------
create or replace function public.guard_vet_booking_integrity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller_email text := lower(nullif(btrim(coalesce(auth.jwt() ->> 'email', '')), ''));
begin
  if coalesce(auth.role(), '') = 'service_role'
     or session_user in ('postgres', 'supabase_admin') then
    return new;
  end if;

  if v_caller_email is null then
    raise exception 'Verified account email required.';
  end if;

  if tg_op = 'INSERT' then
    -- Farmers can only create new bookings in pending status
    new.status := 'pending';
    if lower(coalesce(new.farmer_email, '')) <> v_caller_email then
      raise exception 'Cannot create a booking for another farmer.';
    end if;
  elsif tg_op = 'UPDATE' then
    -- Participants cannot reassign bookings to another victim email
    if lower(coalesce(new.farmer_email, '')) <> lower(coalesce(old.farmer_email, ''))
       or lower(coalesce(new.vet_email, '')) <> lower(coalesce(old.vet_email, '')) then
      raise exception 'Booking participants cannot be reassigned.';
    end if;
    -- Non-vet farmers may only cancel their own booking and cannot self-confirm or tamper with fees
    if lower(coalesce(old.vet_email, '')) <> v_caller_email then
      if new.status not in (old.status, 'cancelled') then
        raise exception 'Only the assigned veterinarian can confirm or complete bookings.';
      end if;
      new.fee := old.fee;
    end if;
  end if;

  return new;
end;
$$;

do $$
begin
  if to_regclass('public.vet_appointment_bookings') is not null then
    drop trigger if exists tr_guard_vet_booking_integrity on public.vet_appointment_bookings;
    create trigger tr_guard_vet_booking_integrity
      before insert or update on public.vet_appointment_bookings
      for each row execute function public.guard_vet_booking_integrity();

    drop policy if exists "Bookings read" on public.vet_appointment_bookings;
    drop policy if exists "Bookings insert" on public.vet_appointment_bookings;
    drop policy if exists "Bookings update" on public.vet_appointment_bookings;
    drop policy if exists "Bookings delete" on public.vet_appointment_bookings;
    drop policy if exists "Bookings participant read" on public.vet_appointment_bookings;
    drop policy if exists "Bookings farmer insert" on public.vet_appointment_bookings;
    drop policy if exists "Bookings participant update" on public.vet_appointment_bookings;
    drop policy if exists "Bookings participant delete" on public.vet_appointment_bookings;
    drop policy if exists "Bookings vet delete" on public.vet_appointment_bookings;

    create policy "Bookings participant read"
      on public.vet_appointment_bookings for select to authenticated
      using (
        nullif(btrim(coalesce((select auth.jwt() ->> 'email'), '')), '') is not null
        and (
          lower(vet_email) = lower(btrim(auth.jwt() ->> 'email'))
          or lower(farmer_email) = lower(btrim(auth.jwt() ->> 'email'))
        )
      );

    create policy "Bookings farmer insert"
      on public.vet_appointment_bookings for insert to authenticated
      with check (
        nullif(btrim(coalesce((select auth.jwt() ->> 'email'), '')), '') is not null
        and lower(farmer_email) = lower(btrim(auth.jwt() ->> 'email'))
        and status = 'pending'
      );

    create policy "Bookings participant update"
      on public.vet_appointment_bookings for update to authenticated
      using (
        nullif(btrim(coalesce((select auth.jwt() ->> 'email'), '')), '') is not null
        and (
          lower(vet_email) = lower(btrim(auth.jwt() ->> 'email'))
          or lower(farmer_email) = lower(btrim(auth.jwt() ->> 'email'))
        )
      )
      with check (
        nullif(btrim(coalesce((select auth.jwt() ->> 'email'), '')), '') is not null
        and (
          lower(vet_email) = lower(btrim(auth.jwt() ->> 'email'))
          or lower(farmer_email) = lower(btrim(auth.jwt() ->> 'email'))
        )
      );

    create policy "Bookings vet delete"
      on public.vet_appointment_bookings for delete to authenticated
      using (
        nullif(btrim(coalesce((select auth.jwt() ->> 'email'), '')), '') is not null
        and lower(vet_email) = lower(btrim(auth.jwt() ->> 'email'))
      );
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 7. ANIMAL OWNERSHIP CHECK ON milk_records & medicine_records UPDATE (H6)
-- ----------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.milk_records') is not null then
    drop policy if exists "Users can update their own milk records" on public.milk_records;
    drop policy if exists "Milk records update own" on public.milk_records;
    create policy "Milk records update own"
      on public.milk_records for update to authenticated
      using ((select auth.uid()) = owner_id)
      with check (
        (select auth.uid()) = owner_id
        and (select owner_id from public.animals where id = animal_id) = (select auth.uid())
      );
  end if;

  if to_regclass('public.medicine_records') is not null then
    drop policy if exists "Users can update their own medicine records" on public.medicine_records;
    drop policy if exists "Medicine records update own" on public.medicine_records;
    create policy "Medicine records update own"
      on public.medicine_records for update to authenticated
      using ((select auth.uid()) = owner_id)
      with check (
        (select auth.uid()) = owner_id
        and (select owner_id from public.animals where id = animal_id) = (select auth.uid())
      );
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 8. STOP TRUSTING user_metadata->>'role' & HARDEN profiles / patients (H10, M5)
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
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
  values (new.id, v_first_name, v_last_name, v_full_name, 'farmer')
  on conflict (id) do nothing;

  return new;
end;
$$;

create or replace function public.restore_deleted_account()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_metadata jsonb;
  v_request_id uuid;
  v_first_name text;
  v_last_name text;
  v_full_name text;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select id into v_request_id
  from public.account_deletion_requests
  where user_id = v_user_id
    and status in ('data_purged', 'completed')
  order by requested_at desc
  limit 1;

  if v_request_id is null then
    return jsonb_build_object('restored', false, 'reason', 'no_deletion_request');
  end if;

  if exists (select 1 from public.profiles where id = v_user_id) then
    return jsonb_build_object('restored', false, 'reason', 'profile_exists');
  end if;

  select raw_user_meta_data into v_metadata
  from auth.users
  where id = v_user_id;

  v_first_name := nullif(btrim(coalesce(v_metadata->>'first_name', '')), '');
  v_last_name := nullif(btrim(coalesce(v_metadata->>'last_name', '')), '');
  v_full_name := nullif(
    btrim(coalesce(v_metadata->>'full_name', concat_ws(' ', v_first_name, v_last_name))),
    ''
  );

  insert into public.profiles (id, first_name, last_name, full_name, role)
  values (v_user_id, v_first_name, v_last_name, v_full_name, 'farmer')
  on conflict (id) do nothing;

  update public.account_deletion_requests
  set status = 'restored'
  where id = v_request_id;

  return jsonb_build_object('ok', true, 'restored', true);
end;
$$;

revoke all on function public.restore_deleted_account() from public, anon;
grant execute on function public.restore_deleted_account() to authenticated;

create or replace function public.guard_profiles_integrity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role'
     and session_user not in ('postgres', 'supabase_admin') then
    if tg_op = 'INSERT' then
      new.role := 'farmer';
    elsif tg_op = 'UPDATE' then
      new.role := old.role;
      new.created_at := old.created_at;
    end if;
  end if;
  return new;
end;
$$;

do $$
begin
  -- Restrict profiles SELECT to own row so users cannot enumerate all member UUIDs/names
  -- and guard profiles.role against client privilege escalation while keeping .upsert() working
  if to_regclass('public.profiles') is not null then
    alter table public.profiles
      add column if not exists first_name text,
      add column if not exists last_name text;

    drop trigger if exists tr_guard_profiles_integrity on public.profiles;
    create trigger tr_guard_profiles_integrity
      before insert or update on public.profiles
      for each row execute function public.guard_profiles_integrity();

    drop policy if exists "Profiles read access" on public.profiles;
    drop policy if exists "Profiles read all" on public.profiles;
    drop policy if exists "Profiles read self" on public.profiles;
    create policy "Profiles read self"
      on public.profiles for select to authenticated
      using ((select auth.uid()) = id);
  end if;

  -- Prevent orphan owner_id = NULL rows in patients (M5)
  if to_regclass('public.patients') is not null then
    delete from public.patients where owner_id is null;
    alter table public.patients alter column owner_id set not null;
    drop policy if exists "Patients authenticated insert" on public.patients;
    drop policy if exists "Patients owner insert" on public.patients;
    create policy "Patients owner insert"
      on public.patients for insert to authenticated
      with check ((select auth.uid()) = owner_id);
  end if;

  -- Ensure account_deletion_requests permits 'restored' status used by restore_deleted_account()
  if to_regclass('public.account_deletion_requests') is not null then
    alter table public.account_deletion_requests drop constraint if exists account_deletion_requests_status_check;
    alter table public.account_deletion_requests
      add constraint account_deletion_requests_status_check
      check (status in ('requested', 'data_purged', 'completed', 'restored')) not valid;
  end if;

  -- Size guards on client-written blobs/JSONB (M6; NOT VALID skips legacy scan, enforces all new writes)
  if to_regclass('public.farmer_profiles') is not null then
    alter table public.farmer_profiles drop constraint if exists farmer_profiles_photo_size_check;
    alter table public.farmer_profiles
      add constraint farmer_profiles_photo_size_check
      check (photo_data_url is null or char_length(photo_data_url) <= 2500000) not valid;
  end if;

  if to_regclass('public.marketplace_listings') is not null then
    alter table public.marketplace_listings drop constraint if exists marketplace_listings_attributes_size_check;
    alter table public.marketplace_listings
      add constraint marketplace_listings_attributes_size_check
      check (attributes is null or pg_column_size(attributes) <= 2500000) not valid;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 9. SET SAFE search_path = public, pg_temp ON ALL REMAINING FUNCTIONS (M4)
-- ----------------------------------------------------------------------------
do $$
declare
  v_fn record;
begin
  for v_fn in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'set_updated_at_column',
        'community_touch_updated_at',
        'farmer_account_touch_updated_at',
        'agro_chemist_touch_updated_at',
        'sync_community_post_upvotes',
        'sync_community_reply_upvotes',
        'sync_community_post_vet_reply',
        'sync_community_event_rsvps',
        'sync_community_group_members'
      )
  loop
    execute format('alter function %s set search_path = public, pg_temp', v_fn.sig);
  end loop;
end $$;
