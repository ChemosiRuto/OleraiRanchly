-- ============================================================================
-- OleraiRanchly: Google Play Compliance, Security Hardening, UGC Moderation,
-- Account Deletion, and Google Play Billing Readiness Migration
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. REVOKE OVERLY BROAD ANON PRIVILEGES GRANTED BY EARLIER MIGRATIONS
-- ----------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all routines in schema public from anon;

alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke all on routines from anon;

-- ----------------------------------------------------------------------------
-- 2. LOCK DOWN PATIENTS, CONSULTATIONS & FOLLOW_UPS TO OWNING USER (VET)
-- ----------------------------------------------------------------------------
alter table public.patients
  alter column owner_id set default auth.uid();

drop policy if exists "Patients authenticated select" on public.patients;
drop policy if exists "Patients authenticated insert" on public.patients;
drop policy if exists "Patients authenticated update" on public.patients;
drop policy if exists "Patients authenticated delete" on public.patients;

create policy "Patients owner select"
  on public.patients for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy "Patients owner insert"
  on public.patients for insert to authenticated
  with check ((select auth.uid()) = coalesce(owner_id, (select auth.uid())));

create policy "Patients owner update"
  on public.patients for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "Patients owner delete"
  on public.patients for delete to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Consultations authenticated select" on public.consultations;
drop policy if exists "Consultations authenticated insert" on public.consultations;
drop policy if exists "Consultations authenticated update" on public.consultations;
drop policy if exists "Consultations authenticated delete" on public.consultations;

create policy "Consultations owner select"
  on public.consultations for select to authenticated
  using (
    exists (
      select 1 from public.patients p
      where p.id = consultations.patient_id
        and p.owner_id = (select auth.uid())
    )
  );

create policy "Consultations owner insert"
  on public.consultations for insert to authenticated
  with check (
    exists (
      select 1 from public.patients p
      where p.id = consultations.patient_id
        and p.owner_id = (select auth.uid())
    )
  );

create policy "Consultations owner update"
  on public.consultations for update to authenticated
  using (
    exists (
      select 1 from public.patients p
      where p.id = consultations.patient_id
        and p.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.patients p
      where p.id = consultations.patient_id
        and p.owner_id = (select auth.uid())
    )
  );

create policy "Consultations owner delete"
  on public.consultations for delete to authenticated
  using (
    exists (
      select 1 from public.patients p
      where p.id = consultations.patient_id
        and p.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Follow-ups authenticated select" on public.follow_ups;
drop policy if exists "Follow-ups authenticated insert" on public.follow_ups;
drop policy if exists "Follow-ups authenticated update" on public.follow_ups;
drop policy if exists "Follow-ups authenticated delete" on public.follow_ups;

create policy "Follow-ups owner select"
  on public.follow_ups for select to authenticated
  using (
    exists (
      select 1 from public.patients p
      where p.id = follow_ups.patient_id
        and p.owner_id = (select auth.uid())
    )
  );

create policy "Follow-ups owner insert"
  on public.follow_ups for insert to authenticated
  with check (
    exists (
      select 1 from public.patients p
      where p.id = follow_ups.patient_id
        and p.owner_id = (select auth.uid())
    )
  );

create policy "Follow-ups owner update"
  on public.follow_ups for update to authenticated
  using (
    exists (
      select 1 from public.patients p
      where p.id = follow_ups.patient_id
        and p.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.patients p
      where p.id = follow_ups.patient_id
        and p.owner_id = (select auth.uid())
    )
  );

create policy "Follow-ups owner delete"
  on public.follow_ups for delete to authenticated
  using (
    exists (
      select 1 from public.patients p
      where p.id = follow_ups.patient_id
        and p.owner_id = (select auth.uid())
    )
  );

-- ----------------------------------------------------------------------------
-- 3. LOCK DOWN VET BOOKING SLOTS, APPOINTMENT BOOKINGS & SURVEILLANCE LOGS
--    (Remove anon access completely; scope PII to farmer/vet participants)
-- ----------------------------------------------------------------------------
drop policy if exists "Booking slots read" on public.vet_booking_slots;
drop policy if exists "Booking slots insert" on public.vet_booking_slots;
drop policy if exists "Booking slots update" on public.vet_booking_slots;
drop policy if exists "Booking slots delete" on public.vet_booking_slots;

create policy "Booking slots authenticated read"
  on public.vet_booking_slots for select to authenticated
  using (
    status <> 'closed'
    or lower(vet_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );

create policy "Booking slots vet insert"
  on public.vet_booking_slots for insert to authenticated
  with check (
    lower(vet_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );

create policy "Booking slots vet update"
  on public.vet_booking_slots for update to authenticated
  using (
    lower(vet_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  )
  with check (
    lower(vet_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );

create policy "Booking slots vet delete"
  on public.vet_booking_slots for delete to authenticated
  using (
    lower(vet_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );

drop policy if exists "Bookings read" on public.vet_appointment_bookings;
drop policy if exists "Bookings insert" on public.vet_appointment_bookings;
drop policy if exists "Bookings update" on public.vet_appointment_bookings;
drop policy if exists "Bookings delete" on public.vet_appointment_bookings;

create policy "Bookings participant read"
  on public.vet_appointment_bookings for select to authenticated
  using (
    lower(vet_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
    or lower(farmer_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );

create policy "Bookings farmer insert"
  on public.vet_appointment_bookings for insert to authenticated
  with check (
    lower(farmer_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );

create policy "Bookings participant update"
  on public.vet_appointment_bookings for update to authenticated
  using (
    lower(vet_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
    or lower(farmer_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  )
  with check (
    lower(vet_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
    or lower(farmer_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );

create policy "Bookings participant delete"
  on public.vet_appointment_bookings for delete to authenticated
  using (
    lower(vet_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
    or lower(farmer_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );

drop policy if exists "Surveillance read" on public.vet_surveillance_logs;
drop policy if exists "Surveillance insert" on public.vet_surveillance_logs;
drop policy if exists "Surveillance update" on public.vet_surveillance_logs;
drop policy if exists "Surveillance delete" on public.vet_surveillance_logs;

create policy "Surveillance vet read"
  on public.vet_surveillance_logs for select to authenticated
  using (
    lower(vet_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );

create policy "Surveillance vet insert"
  on public.vet_surveillance_logs for insert to authenticated
  with check (
    lower(vet_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );

create policy "Surveillance vet update"
  on public.vet_surveillance_logs for update to authenticated
  using (
    lower(vet_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  )
  with check (
    lower(vet_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );

create policy "Surveillance vet delete"
  on public.vet_surveillance_logs for delete to authenticated
  using (
    lower(vet_email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );

-- ----------------------------------------------------------------------------
-- 4. PREVENT SELF-VERIFICATION ON AGRO-CHEMIST PROFILES
-- ----------------------------------------------------------------------------
create or replace function public.guard_agro_verification_status()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if current_user <> 'service_role' and coalesce((select auth.role()), '') <> 'service_role' then
    if tg_op = 'INSERT' then
      if new.verification_status = 'Verified' then
        new.verification_status := 'Pending Review';
      end if;
    elsif tg_op = 'UPDATE' then
      if new.verification_status = 'Verified' and old.verification_status <> 'Verified' then
        new.verification_status := old.verification_status;
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists tr_guard_agro_verification_status on public.agro_chemist_profiles;
create trigger tr_guard_agro_verification_status
  before insert or update on public.agro_chemist_profiles
  for each row execute function public.guard_agro_verification_status();

-- ----------------------------------------------------------------------------
-- 5. UNIFIED ALL-ACCESS MEMBERSHIP (KSh 100/MONTH FOR ALL 3 DASHBOARDS)
--    + 7-DAY FREE TRIAL WINDOW
-- ----------------------------------------------------------------------------
alter table public.dashboard_entitlements
  drop constraint if exists dashboard_entitlements_role_check;

alter table public.dashboard_entitlements
  add constraint dashboard_entitlements_role_check
    check (role in ('all', 'farmer', 'veterinarian', 'agro-chemist'));

alter table public.dashboard_entitlements
  add column if not exists platform text not null default 'web'
    check (platform in ('google_play', 'web', 'manual')),
  add column if not exists play_product_id text,
  add column if not exists play_purchase_token text,
  add column if not exists play_order_id text,
  add column if not exists auto_renewing boolean not null default false;

create index if not exists idx_dashboard_entitlements_play_token
  on public.dashboard_entitlements(play_purchase_token)
  where play_purchase_token is not null;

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
  v_trial_until timestamptz;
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

  -- One active 'all' membership (KSh 100/month) unlocks Farmer, Veterinarian & Agro-Vet
  -- without additional charges; also honors legacy per-role active rows.
  select * into v_entitlement
  from public.dashboard_entitlements
  where owner_id = v_user_id
    and role in ('all', p_role)
    and status = 'active'
    and access_until is not null
    and access_until >= now()
  order by access_until desc
  limit 1;

  v_trial_until := v_created_at + interval '7 days';

  v_has_paid_access := v_entitlement.owner_id is not null;

  if v_has_paid_access then
    return jsonb_build_object(
      'allowed', true,
      'reason', 'paid',
      'accessUntil', v_entitlement.access_until
    );
  end if;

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
-- 6. USER-GENERATED CONTENT (UGC) REPORTING & USER BLOCKING (PLAY MANDATE)
-- ----------------------------------------------------------------------------
create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  target_type text not null check (target_type in ('forum_post', 'forum_reply', 'marketplace_listing', 'community_event', 'community_guide', 'community_group', 'user')),
  target_id text not null,
  reported_user_identifier text,
  reason text not null check (char_length(trim(reason)) >= 3 and char_length(reason) <= 120),
  details text check (details is null or char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'reviewed', 'actioned', 'dismissed')),
  created_at timestamptz not null default now()
);

create index if not exists idx_content_reports_reporter on public.content_reports(reporter_id, created_at desc);
create index if not exists idx_content_reports_status on public.content_reports(status, created_at desc);

alter table public.content_reports enable row level security;

drop policy if exists "Users can view own content reports" on public.content_reports;
create policy "Users can view own content reports"
  on public.content_reports for select to authenticated
  using ((select auth.uid()) = reporter_id);

drop policy if exists "Users can submit content reports" on public.content_reports;
create policy "Users can submit content reports"
  on public.content_reports for insert to authenticated
  with check ((select auth.uid()) = reporter_id);

grant select, insert on public.content_reports to authenticated;

create table if not exists public.user_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  blocked_identifier text not null check (char_length(trim(blocked_identifier)) >= 2 and char_length(blocked_identifier) <= 200),
  blocked_label text,
  created_at timestamptz not null default now(),
  unique(blocker_id, blocked_identifier)
);

create index if not exists idx_user_blocks_blocker on public.user_blocks(blocker_id);

alter table public.user_blocks enable row level security;

drop policy if exists "Users can read own blocks" on public.user_blocks;
create policy "Users can read own blocks"
  on public.user_blocks for select to authenticated
  using ((select auth.uid()) = blocker_id);

drop policy if exists "Users can create own blocks" on public.user_blocks;
create policy "Users can create own blocks"
  on public.user_blocks for insert to authenticated
  with check ((select auth.uid()) = blocker_id);

drop policy if exists "Users can remove own blocks" on public.user_blocks;
create policy "Users can remove own blocks"
  on public.user_blocks for delete to authenticated
  using ((select auth.uid()) = blocker_id);

grant select, insert, delete on public.user_blocks to authenticated;

-- ----------------------------------------------------------------------------
-- 7. ACCOUNT & DATA DELETION REQUESTS + SELF-SERVICE PURGE RPC (PLAY MANDATE)
-- ----------------------------------------------------------------------------
create table if not exists public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  email text not null,
  reason text check (reason is null or char_length(reason) <= 500),
  source text not null default 'in_app' check (source in ('in_app', 'web')),
  status text not null default 'data_purged' check (status in ('requested', 'data_purged', 'completed')),
  requested_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_account_deletion_email on public.account_deletion_requests(lower(email));

alter table public.account_deletion_requests enable row level security;

drop policy if exists "Users can read own deletion requests" on public.account_deletion_requests;
create policy "Users can read own deletion requests"
  on public.account_deletion_requests for select to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.account_deletion_requests to authenticated;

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

  -- Purge farmer records & community content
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
