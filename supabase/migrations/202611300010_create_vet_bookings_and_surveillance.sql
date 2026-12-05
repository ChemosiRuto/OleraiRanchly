-- ============================================================================
-- OleraiRanchly: Vet Bookings, Slots, and Surveillance Schema Migration
-- Target Schema: public
-- Tables: vet_booking_slots, vet_appointment_bookings, vet_surveillance_logs
-- ============================================================================

-- Booking slots table
create table if not exists public.vet_booking_slots (
  id uuid primary key default gen_random_uuid(),
  vet_email text not null,
  vet_name text not null,
  practice_name text,
  service_type text not null,
  date date not null,
  start_time text not null,
  end_time text not null,
  location text not null,
  phone text,
  fee numeric(10,2) not null default 0.00,
  notes text,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Appointment bookings table
create table if not exists public.vet_appointment_bookings (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid references public.vet_booking_slots(id) on delete set null,
  vet_email text not null,
  vet_name text not null,
  farmer_email text not null,
  patient text not null,
  owner text not null,
  animal text not null,
  date date not null,
  time text not null,
  type text not null,
  status text not null default 'pending',
  fee numeric(10,2) not null default 0.00,
  phone text,
  location text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Surveillance logs table (Clinical Intelligence)
create table if not exists public.vet_surveillance_logs (
  id uuid primary key default gen_random_uuid(),
  vet_email text not null,
  disease_name text not null,
  species text not null default 'Bovine',
  drug_name text,
  drug_category text,
  county text not null,
  date date not null default current_date,
  cases_count integer not null default 1,
  notes text,
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_vet_slots_email on public.vet_booking_slots(vet_email);
create index if not exists idx_vet_slots_date_status on public.vet_booking_slots(date, status);

create index if not exists idx_vet_bookings_vet_email on public.vet_appointment_bookings(vet_email);
create index if not exists idx_vet_bookings_farmer_email on public.vet_appointment_bookings(farmer_email);
create index if not exists idx_vet_bookings_date_status on public.vet_appointment_bookings(date, status);

create index if not exists idx_vet_surveillance_email on public.vet_surveillance_logs(vet_email);
create index if not exists idx_vet_surveillance_county on public.vet_surveillance_logs(county);
create index if not exists idx_vet_surveillance_date on public.vet_surveillance_logs(date);

-- RLS
alter table public.vet_booking_slots enable row level security;
alter table public.vet_appointment_bookings enable row level security;
alter table public.vet_surveillance_logs enable row level security;

-- Policies for booking slots
drop policy if exists "Booking slots read" on public.vet_booking_slots;
create policy "Booking slots read" on public.vet_booking_slots for select to authenticated, anon using (true);

drop policy if exists "Booking slots insert" on public.vet_booking_slots;
create policy "Booking slots insert" on public.vet_booking_slots for insert to authenticated, anon with check (true);

drop policy if exists "Booking slots update" on public.vet_booking_slots;
create policy "Booking slots update" on public.vet_booking_slots for update to authenticated, anon using (true) with check (true);

drop policy if exists "Booking slots delete" on public.vet_booking_slots;
create policy "Booking slots delete" on public.vet_booking_slots for delete to authenticated, anon using (true);

-- Policies for appointment bookings
drop policy if exists "Bookings read" on public.vet_appointment_bookings;
create policy "Bookings read" on public.vet_appointment_bookings for select to authenticated, anon using (true);

drop policy if exists "Bookings insert" on public.vet_appointment_bookings;
create policy "Bookings insert" on public.vet_appointment_bookings for insert to authenticated, anon with check (true);

drop policy if exists "Bookings update" on public.vet_appointment_bookings;
create policy "Bookings update" on public.vet_appointment_bookings for update to authenticated, anon using (true) with check (true);

drop policy if exists "Bookings delete" on public.vet_appointment_bookings;
create policy "Bookings delete" on public.vet_appointment_bookings for delete to authenticated, anon using (true);

-- Policies for surveillance logs
drop policy if exists "Surveillance read" on public.vet_surveillance_logs;
create policy "Surveillance read" on public.vet_surveillance_logs for select to authenticated, anon using (true);

drop policy if exists "Surveillance insert" on public.vet_surveillance_logs;
create policy "Surveillance insert" on public.vet_surveillance_logs for insert to authenticated, anon with check (true);

drop policy if exists "Surveillance update" on public.vet_surveillance_logs;
create policy "Surveillance update" on public.vet_surveillance_logs for update to authenticated, anon using (true) with check (true);

drop policy if exists "Surveillance delete" on public.vet_surveillance_logs;
create policy "Surveillance delete" on public.vet_surveillance_logs for delete to authenticated, anon using (true);

-- Grants
grant usage on schema public to postgres, anon, authenticated, service_role;
grant all on all tables in schema public to postgres, anon, authenticated, service_role;
grant all on all sequences in schema public to postgres, anon, authenticated, service_role;

alter default privileges in schema public grant all on tables to postgres, anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to postgres, anon, authenticated, service_role;
