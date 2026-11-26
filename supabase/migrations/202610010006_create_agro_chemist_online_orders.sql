create table if not exists public.agro_chemist_online_orders (
  seller_id uuid not null references auth.users(id) on delete cascade,
  order_id text not null check (length(btrim(order_id)) between 1 and 80),
  farmer_id uuid not null references auth.users(id) on delete cascade,
  order_data jsonb not null check (jsonb_typeof(order_data) = 'object'),
  status text not null default 'Pending'
    check (status in ('Pending', 'Packed', 'Dispatched', 'Delivered')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (seller_id, order_id)
);

create index if not exists agro_chemist_orders_seller_created_at_idx
  on public.agro_chemist_online_orders (seller_id, created_at desc);

create index if not exists agro_chemist_orders_farmer_created_at_idx
  on public.agro_chemist_online_orders (farmer_id, created_at desc);

alter table public.agro_chemist_online_orders enable row level security;

drop policy if exists "Buyers and shop owners can read their orders"
  on public.agro_chemist_online_orders;
create policy "Buyers and shop owners can read their orders"
  on public.agro_chemist_online_orders for select to authenticated
  using ((select auth.uid()) = seller_id or (select auth.uid()) = farmer_id);

drop policy if exists "Shop owners can update their order status"
  on public.agro_chemist_online_orders;
create policy "Shop owners can update their order status"
  on public.agro_chemist_online_orders for update to authenticated
  using ((select auth.uid()) = seller_id)
  with check ((select auth.uid()) = seller_id);

grant select on public.agro_chemist_online_orders to authenticated;
grant update (status, updated_at) on public.agro_chemist_online_orders to authenticated;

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
  v_order_id text;
  v_item jsonb;
  v_product_id text;
  v_qty integer;
  v_listing_id uuid;
  v_attributes jsonb;
  v_product jsonb;
  v_product_string text;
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
  v_debts jsonb;
  v_sale jsonb;
  v_payment text;
  v_status text := 'Pending';
  v_item_count integer := 0;
begin
  if v_farmer_id is null then
    raise exception 'Sign in before placing an order.';
  end if;
  if p_seller_id is null or jsonb_typeof(p_order) <> 'object' then
    raise exception 'The order details are invalid.';
  end if;
  v_order_id := p_order->>'id';
  if v_order_id is null or length(btrim(v_order_id)) = 0 then
    raise exception 'The order ID is required.';
  end if;
  if jsonb_typeof(p_order->'items') <> 'array' or jsonb_array_length(p_order->'items') = 0 then
    raise exception 'Add at least one product to the order.';
  end if;
  if exists (
    select 1
    from public.agro_chemist_online_orders
    where seller_id = p_seller_id and order_id = v_order_id
  ) then
    raise exception 'This order has already been submitted.';
  end if;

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
    if v_product_id is null or v_qty is null or v_qty < 1 then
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
    v_stock := (v_product->>'stock')::integer;
    v_sell_price := (v_product->>'sellPrice')::numeric;
    v_buy_price := coalesce((v_product->>'buyPrice')::numeric, 0);
    if v_stock < v_qty then
      raise exception 'Not enough stock is available for %.', v_product->>'name';
    end if;
    if (v_item->>'unitPrice')::numeric <> v_sell_price then
      raise exception 'The price changed for %. Refresh the marketplace and try again.', v_product->>'name';
    end if;

    v_offer := nullif(v_item->>'offeredUnitPrice', '')::numeric;
    v_discount := coalesce((v_item->>'discountPct')::numeric, 0);
    if v_offer is not null then
      if coalesce((v_product->>'negotiable')::boolean, false) is false then
        raise exception 'Price negotiation is not enabled for %.', v_product->>'name';
      end if;
      v_min_price := greatest(
        v_buy_price,
        coalesce((v_product->>'minNegotiablePrice')::numeric, round(v_sell_price * 0.85))
      );
      if v_offer < v_min_price or v_offer >= v_sell_price then
        raise exception 'The negotiated price for % is outside the accepted range.', v_product->>'name';
      end if;
      v_effective_price := v_offer;
    elsif v_discount > 0 then
      v_bulk_min := coalesce((v_product->>'bulkMinQty')::integer, 0);
      v_bulk_pct := coalesce((v_product->>'bulkDiscountPct')::numeric, 0);
      if v_bulk_min < 1 or v_bulk_pct <> v_discount or v_qty < v_bulk_min then
        raise exception 'The bulk discount for % is not valid.', v_product->>'name';
      end if;
      v_effective_price := round(v_sell_price * (1 - v_discount / 100));
    else
      v_effective_price := v_sell_price;
    end if;

    v_line_total := v_effective_price * v_qty;
    if (v_item->>'lineTotal')::numeric <> v_line_total then
      raise exception 'The total changed for %. Refresh the marketplace and try again.', v_product->>'name';
    end if;

    if coalesce(p_order->>'fulfilment', '') = 'delivery' then
      if coalesce((v_product->>'deliveryAvailable')::boolean, true) is false then
        raise exception 'Farm delivery is not available for %.', v_product->>'name';
      end if;
      v_expected_delivery_fee := greatest(
        v_expected_delivery_fee,
        coalesce((v_product->>'deliveryFeeKsh')::numeric, 250)
      );
    end if;

    v_subtotal := v_subtotal + (v_sell_price * v_qty);
    v_discount_total := v_discount_total + ((v_sell_price - v_effective_price) * v_qty);
    v_cost := v_cost + (v_buy_price * v_qty);
    v_units := v_units + v_qty;
    v_items_text := concat_ws(' + ', nullif(v_items_text, ''), v_qty || 'x ' || (v_product->>'name'));

    v_product := jsonb_set(v_product, '{stock}', to_jsonb(v_stock - v_qty), true);
    v_product := jsonb_set(
      v_product,
      '{unitsSold30d}',
      to_jsonb(coalesce((v_product->>'unitsSold30d')::integer, 0) + v_qty),
      true
    );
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
  if coalesce(p_order->>'fulfilment', '') = 'delivery' and v_delivery_fee <> v_expected_delivery_fee then
    raise exception 'The delivery fee changed. Review the order and try again.';
  end if;
  if coalesce(p_order->>'fulfilment', '') = 'pickup' and v_delivery_fee <> 0 then
    raise exception 'Pickup orders cannot include a delivery fee.';
  end if;
  if (p_order->>'subtotal')::numeric <> v_subtotal
    or (p_order->>'discountTotal')::numeric <> v_discount_total then
    raise exception 'The order totals changed. Refresh the marketplace and try again.';
  end if;
  v_order_total := v_subtotal - v_discount_total + v_delivery_fee;
  if (p_order->>'total')::numeric <> v_order_total then
    raise exception 'The order total is invalid.';
  end if;

  v_payment := case p_order->>'paymentMethod'
    when 'M-Pesa' then 'M-Pesa'
    when 'Credit' then 'Credit'
    when 'Bank/Card' then 'Bank'
    else null
  end;
  if v_payment is null then
    raise exception 'Choose a supported payment method.';
  end if;

  v_sale := jsonb_build_object(
    'id', v_order_id,
    'date', p_order->>'dateIso',
    'customer', coalesce(p_order->>'farmerName', 'Farmer') || ' (Online)',
    'items', v_items_text,
    'total', v_order_total,
    'units', v_units,
    'cost', v_cost,
    'payment', v_payment,
    'etims', 'pending'
  );
  v_sales := jsonb_build_array(v_sale) || coalesce(v_state->'sales', '[]'::jsonb);
  v_customers := coalesce(v_state->'customers', '[]'::jsonb);

  select customer into v_customer
  from jsonb_array_elements(v_customers) as customer
  where customer->>'phone' = p_order->>'farmerPhone'
    or lower(customer->>'name') = lower(p_order->>'farmerName')
  limit 1;

  if v_customer is null then
    v_customer_id := 'C' || lpad((jsonb_array_length(v_customers) + 1)::text, 3, '0');
    v_customers := jsonb_build_array(jsonb_build_object(
      'id', v_customer_id,
      'name', coalesce(p_order->>'farmerName', 'Farmer'),
      'phone', coalesce(p_order->>'farmerPhone', ''),
      'location', coalesce(p_order->>'farmerCounty', '') || ' (Online Marketplace)',
      'totalSpent', v_order_total,
      'orders', 1,
      'debt', case when v_payment = 'Credit' then v_order_total else 0 end,
      'joined', p_order->>'dateIso'
    )) || v_customers;
  else
    v_customer_id := v_customer->>'id';
    select jsonb_agg(
      case
        when customer->>'id' = v_customer_id then
          customer || jsonb_build_object(
            'orders', coalesce((customer->>'orders')::integer, 0) + 1,
            'totalSpent', coalesce((customer->>'totalSpent')::numeric, 0) + v_order_total,
            'debt', coalesce((customer->>'debt')::numeric, 0) + case when v_payment = 'Credit' then v_order_total else 0 end
          )
        else customer
      end
    )
    into v_customers
    from jsonb_array_elements(v_customers) as customer;
  end if;

  v_debts := coalesce(v_state->'debts', '[]'::jsonb);
  if v_payment = 'Credit' then
    v_debts := jsonb_build_array(jsonb_build_object(
      'customerId', v_customer_id,
      'name', coalesce(p_order->>'farmerName', 'Farmer'),
      'phone', coalesce(p_order->>'farmerPhone', ''),
      'amount', v_order_total,
      'since', p_order->>'dateIso',
      'days', 0,
      'item', v_items_text || ' (' || v_order_id || ')'
    )) || v_debts;
  end if;

  update public.agro_chemist_dashboard_state
  set state = jsonb_set(
    jsonb_set(
      jsonb_set(
        jsonb_set(v_state, '{products}', v_products, true),
        '{sales}', v_sales, true
      ),
      '{customers}', v_customers, true
    ),
    '{debts}', v_debts, true
  ), updated_at = now()
  where owner_id = p_seller_id;

  p_order := p_order || jsonb_build_object(
    'sellerId', p_seller_id,
    'farmerId', v_farmer_id,
    'status', v_status,
    'etimsRef', null
  );
  insert into public.agro_chemist_online_orders (
    seller_id, order_id, farmer_id, order_data, status
  ) values (
    p_seller_id, v_order_id, v_farmer_id, p_order, v_status
  );

  return p_order;
end;
$$;

revoke all on function public.place_agro_chemist_order(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.place_agro_chemist_order(uuid, jsonb) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'agro_chemist_online_orders'
    ) then
      alter publication supabase_realtime add table public.agro_chemist_online_orders;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'agro_chemist_dashboard_state'
    ) then
      alter publication supabase_realtime add table public.agro_chemist_dashboard_state;
    end if;
  end if;
end;
$$;
