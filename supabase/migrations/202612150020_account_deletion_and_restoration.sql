-- ============================================================================
-- OleraiRanchly: Deterministic account deletion + seamless access restoration
-- ----------------------------------------------------------------------------
-- Deletion remains permanent erasure of personal/workspace data (Google Play
-- Data Safety + Privacy commitments). This migration closes the gaps that made
-- re-entry after deletion inconsistent:
--   1. delete_my_account_data() now also purges dashboard_entitlements, so a
--      deleted account cannot retain paid/trial access (previously entitlements
--      only disappeared via the auth.users cascade when the service-role key
--      happened to be configured).
--   2. account_deletion_requests gains a 'restored' status used when a user
--      whose auth record survived deletion (no service-role key configured)
--      signs in again.
--   3. restore_deleted_account() recreates the public.profiles row (mirroring
--      handle_new_user) and marks the tombstone 'restored', so the user lands
--      in a fresh, empty workspace and can log in as usual. Workspace data
--      itself is NOT resurrected — it was permanently purged at deletion.
-- ============================================================================

alter table public.account_deletion_requests
  drop constraint if exists account_deletion_requests_status_check;

alter table public.account_deletion_requests
  add constraint account_deletion_requests_status_check
  check (status in ('requested', 'data_purged', 'completed', 'restored'));

create index if not exists idx_account_deletion_user
  on public.account_deletion_requests(user_id, requested_at desc);

-- ----------------------------------------------------------------------------
-- 1. EXTEND delete_my_account_data() WITH ENTITLEMENT PURGE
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

  -- Purge membership entitlements so a deleted account retains no paid/trial
  -- access if its auth record survives (service-role key not configured).
  delete from public.dashboard_entitlements where owner_id = v_user_id;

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

-- ----------------------------------------------------------------------------
-- 2. RESTORE ACCESS ON SIGN-IN AFTER DELETION
--    Recreates only the profile shell (fresh empty workspace); purged
--    workspace data is never resurrected.
-- ----------------------------------------------------------------------------
create or replace function public.restore_deleted_account()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text;
  v_metadata jsonb;
  v_request_id uuid;
  v_first_name text;
  v_last_name text;
  v_full_name text;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  -- Latest deletion tombstone for this exact user (auth.uid() server-side, so
  -- one user can never restore another user's account).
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

  select email, raw_user_meta_data into v_email, v_metadata
  from auth.users
  where id = v_user_id;

  v_first_name := nullif(btrim(coalesce(v_metadata->>'first_name', '')), '');
  v_last_name := nullif(btrim(coalesce(v_metadata->>'last_name', '')), '');
  v_full_name := nullif(
    btrim(
      coalesce(
        v_metadata->>'full_name',
        concat_ws(' ', v_first_name, v_last_name)
      )
    ),
    ''
  );

  insert into public.profiles (id, first_name, last_name, full_name, role)
  values (
    v_user_id,
    v_first_name,
    v_last_name,
    coalesce(v_full_name, v_email),
    coalesce(nullif(btrim(coalesce(v_metadata->>'role', '')), ''), 'Veterinarian')
  )
  on conflict (id) do nothing;

  update public.account_deletion_requests
  set status = 'restored'
  where id = v_request_id;

  return jsonb_build_object('ok', true, 'restored', true);
end;
$$;

revoke all on function public.restore_deleted_account() from public, anon;
grant execute on function public.restore_deleted_account() to authenticated;
