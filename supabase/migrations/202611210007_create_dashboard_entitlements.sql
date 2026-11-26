create table if not exists public.dashboard_entitlements (
  owner_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('farmer', 'veterinarian', 'agro-chemist')),
  status text not null default 'active'
    check (status in ('active', 'cancelled', 'expired', 'pending')),
  access_until timestamptz,
  provider text,
  payment_reference text,
  amount_ksh numeric(12, 2),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id, role)
);

alter table public.dashboard_entitlements enable row level security;

drop policy if exists "Users can read their dashboard entitlement"
  on public.dashboard_entitlements;
create policy "Users can read their dashboard entitlement"
  on public.dashboard_entitlements for select to authenticated
  using ((select auth.uid()) = owner_id);

grant select on public.dashboard_entitlements to authenticated;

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
  v_entitlement public.dashboard_entitlements%rowtype;
  v_grace_until timestamptz;
  v_has_paid_access boolean := false;
begin
  if v_user_id is null then
    return jsonb_build_object('allowed', false, 'reason', 'unauthenticated');
  end if;

  if p_role not in ('farmer', 'veterinarian', 'agro-chemist') then
    return jsonb_build_object('allowed', false, 'reason', 'invalid_role');
  end if;

  select created_at into v_created_at
  from auth.users
  where id = v_user_id;

  select * into v_entitlement
  from public.dashboard_entitlements
  where owner_id = v_user_id
    and role = p_role;

  v_grace_until := v_created_at + interval '40 days';

  v_has_paid_access :=
    v_entitlement.owner_id is not null
    and v_entitlement.status = 'active'
    and v_entitlement.access_until is not null
    and v_entitlement.access_until >= now();

  if v_has_paid_access then
    return jsonb_build_object(
      'allowed', true,
      'reason', 'paid',
      'accessUntil', v_entitlement.access_until
    );
  end if;

  if v_grace_until > now() then
    return jsonb_build_object(
      'allowed', true,
      'reason', 'grace',
      'accessUntil', v_grace_until
    );
  end if;

  return jsonb_build_object(
    'allowed', false,
    'reason', 'payment_required',
    'accessUntil', v_grace_until
  );
end;
$$;

revoke all on function public.get_dashboard_access(text) from public, anon;
grant execute on function public.get_dashboard_access(text) to authenticated;
