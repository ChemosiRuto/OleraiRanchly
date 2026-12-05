-- ============================================================================
-- OleraiRanchly: Add first_name & last_name to public.profiles
-- Persists sign-up first_name, last_name, and full_name from auth.users metadata
-- ============================================================================

alter table public.profiles
  add column if not exists first_name text,
  add column if not exists last_name text;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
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
  values (
    new.id,
    v_first_name,
    v_last_name,
    coalesce(v_full_name, new.email),
    coalesce(nullif(btrim(coalesce(new.raw_user_meta_data->>'role', '')), ''), 'Veterinarian')
  )
  on conflict (id) do update
    set
      first_name = coalesce(excluded.first_name, public.profiles.first_name),
      last_name = coalesce(excluded.last_name, public.profiles.last_name),
      full_name = coalesce(excluded.full_name, public.profiles.full_name),
      updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill existing profiles from auth.users metadata where available
update public.profiles p
set
  first_name = coalesce(p.first_name, nullif(btrim(coalesce(u.raw_user_meta_data->>'first_name', '')), '')),
  last_name = coalesce(p.last_name, nullif(btrim(coalesce(u.raw_user_meta_data->>'last_name', '')), '')),
  full_name = coalesce(
    nullif(btrim(coalesce(u.raw_user_meta_data->>'full_name', '')), ''),
    nullif(btrim(concat_ws(' ', u.raw_user_meta_data->>'first_name', u.raw_user_meta_data->>'last_name')), ''),
    p.full_name
  )
from auth.users u
where p.id = u.id;
