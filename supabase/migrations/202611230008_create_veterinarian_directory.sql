create table if not exists public.veterinarian_profiles (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (length(btrim(full_name)) between 1 and 120),
  professional_title text not null check (length(btrim(professional_title)) between 1 and 120),
  specialty text not null check (length(btrim(specialty)) between 1 and 120),
  county text not null check (length(btrim(county)) between 1 and 80),
  service_area text not null check (length(btrim(service_area)) between 1 and 160),
  contact_phone text not null check (length(btrim(contact_phone)) between 1 and 40),
  availability text not null check (length(btrim(availability)) between 1 and 160),
  is_available boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.veterinarian_profiles enable row level security;

drop policy if exists "Users can read available veterinarian profiles"
  on public.veterinarian_profiles;
create policy "Users can read available veterinarian profiles"
  on public.veterinarian_profiles for select to authenticated
  using (is_available or owner_id = (select auth.uid()));

drop policy if exists "Veterinarians can create their own profile"
  on public.veterinarian_profiles;
create policy "Veterinarians can create their own profile"
  on public.veterinarian_profiles for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and coalesce((public.get_dashboard_access('veterinarian')->>'allowed')::boolean, false)
  );

drop policy if exists "Veterinarians can update their own profile"
  on public.veterinarian_profiles;
create policy "Veterinarians can update their own profile"
  on public.veterinarian_profiles for update to authenticated
  using (
    owner_id = (select auth.uid())
    and coalesce((public.get_dashboard_access('veterinarian')->>'allowed')::boolean, false)
  )
  with check (
    owner_id = (select auth.uid())
    and coalesce((public.get_dashboard_access('veterinarian')->>'allowed')::boolean, false)
  );

grant select, insert, update on public.veterinarian_profiles to authenticated;
