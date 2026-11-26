create table if not exists public.agro_chemist_dashboard_state (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb check (jsonb_typeof(state) = 'object'),
  updated_at timestamptz not null default now()
);

alter table public.agro_chemist_dashboard_state enable row level security;

drop policy if exists "Agro-chemists can read their own dashboard state"
  on public.agro_chemist_dashboard_state;
create policy "Agro-chemists can read their own dashboard state"
  on public.agro_chemist_dashboard_state for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Agro-chemists can create their own dashboard state"
  on public.agro_chemist_dashboard_state;
create policy "Agro-chemists can create their own dashboard state"
  on public.agro_chemist_dashboard_state for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Agro-chemists can update their own dashboard state"
  on public.agro_chemist_dashboard_state;
create policy "Agro-chemists can update their own dashboard state"
  on public.agro_chemist_dashboard_state for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

grant select, insert, update on public.agro_chemist_dashboard_state to authenticated;
