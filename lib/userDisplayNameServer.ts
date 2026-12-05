import type { SupabaseClient } from '@supabase/supabase-js';
import { extractFirstName } from './userDisplayName';

export type DashboardRoleKey = 'farmer' | 'veterinarian' | 'agro-chemist';

export async function resolveDashboardFirstName(
  supabase: SupabaseClient,
  email: string,
  role: DashboardRoleKey,
): Promise<{ firstName: string; fullName: string }> {
  const fallback =
    role === 'farmer' ? 'Farmer' : role === 'veterinarian' ? 'Doctor' : 'Agro-Vet';

  const { data: userRes } = await supabase.auth.getUser();
  const user = userRes.user;
  if (!user) {
    return { firstName: extractFirstName([], email, fallback), fullName: '' };
  }

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const metaFirst = typeof meta.first_name === 'string' ? meta.first_name.trim() : '';
  const metaLast = typeof meta.last_name === 'string' ? meta.last_name.trim() : '';
  const metaFull =
    (typeof meta.full_name === 'string' ? meta.full_name.trim() : '') ||
    [metaFirst, metaLast].filter(Boolean).join(' ').trim();

  const roleProfilePromise =
    role === 'farmer'
      ? supabase.from('farmer_profiles').select('full_name').eq('user_id', user.id).maybeSingle()
      : role === 'agro-chemist'
        ? supabase.from('agro_chemist_profiles').select('owner_full_name').eq('user_id', user.id).maybeSingle()
        : supabase.from('veterinarian_profiles').select('full_name').eq('owner_id', user.id).maybeSingle();

  const [sharedRes, roleRes] = await Promise.all([
    supabase.from('profiles').select('first_name, last_name, full_name').eq('id', user.id).maybeSingle(),
    roleProfilePromise,
  ]);

  const shared = (sharedRes.data ?? null) as {
    first_name?: string | null;
    last_name?: string | null;
    full_name?: string | null;
  } | null;

  const roleRow = (roleRes.data ?? null) as {
    full_name?: string | null;
    owner_full_name?: string | null;
  } | null;

  const roleFullName = (roleRow?.owner_full_name ?? roleRow?.full_name ?? '').trim();
  const sharedFirst = (shared?.first_name ?? '').trim();
  const sharedFull =
    (shared?.full_name && !shared.full_name.includes('@') ? shared.full_name.trim() : '') ||
    [sharedFirst, (shared?.last_name ?? '').trim()].filter(Boolean).join(' ').trim();

  const resolvedFullName = roleFullName || sharedFull || metaFull || '';
  const firstName = extractFirstName(
    [roleFullName, sharedFirst, metaFirst, sharedFull, metaFull],
    email,
    fallback,
  );

  return { firstName, fullName: resolvedFullName };
}
