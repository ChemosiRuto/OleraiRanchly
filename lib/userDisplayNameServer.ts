import type { SupabaseClient } from '@supabase/supabase-js';
import { extractFirstName, isEmailDerivedName } from './userDisplayName';

export type DashboardRoleKey = 'farmer' | 'veterinarian' | 'agro-chemist';

type KnownUserIdentity = {
  userId?: string | null;
  userMetadata?: Record<string, unknown> | null;
};

function pickRealName(candidates: ReadonlyArray<string | null | undefined>, email: string): string {
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.includes('@')) continue;
    if (isEmailDerivedName(trimmed, email)) continue;
    return trimmed;
  }
  return '';
}

export async function resolveDashboardFirstName(
  supabase: SupabaseClient,
  email: string,
  role: DashboardRoleKey,
  knownIdentity?: KnownUserIdentity,
): Promise<{ firstName: string; fullName: string }> {
  const fallback =
    role === 'farmer' ? 'Farmer' : role === 'veterinarian' ? 'Doctor' : 'Agro-Vet';

  let userId = typeof knownIdentity?.userId === 'string' && knownIdentity.userId ? knownIdentity.userId : '';
  let meta: Record<string, unknown> =
    knownIdentity?.userMetadata && typeof knownIdentity.userMetadata === 'object'
      ? knownIdentity.userMetadata
      : {};

  // Avoid an extra auth.getUser() round-trip when verified JWT claims already provided userId.
  if (!userId) {
    try {
      const { data: userRes } = await supabase.auth.getUser();
      const user = userRes.user;
      if (!user) {
        return { firstName: extractFirstName([], email, fallback), fullName: '' };
      }
      userId = user.id;
      meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    } catch {
      return { firstName: extractFirstName([], email, fallback), fullName: '' };
    }
  }

  const metaFirst = typeof meta.first_name === 'string' ? meta.first_name.trim() : '';
  const metaLast = typeof meta.last_name === 'string' ? meta.last_name.trim() : '';
  const metaName = typeof meta.name === 'string' ? meta.name.trim() : '';
  const metaFull =
    (typeof meta.full_name === 'string' ? meta.full_name.trim() : '') ||
    [metaFirst, metaLast].filter(Boolean).join(' ').trim() ||
    metaName;

  const [sharedSettled, farmerSettled, agroSettled, vetSettled] = await Promise.allSettled([
    supabase
      .from('profiles')
      .select('first_name, last_name, full_name')
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('farmer_profiles')
      .select('full_name')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('agro_chemist_profiles')
      .select('owner_full_name')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('veterinarian_profiles')
      .select('full_name')
      .eq('owner_id', userId)
      .maybeSingle(),
  ]);

  const shared = (
    sharedSettled.status === 'fulfilled' ? sharedSettled.value.data : null
  ) as {
    first_name?: string | null;
    last_name?: string | null;
    full_name?: string | null;
  } | null;

  const farmerFullName = (
    (farmerSettled.status === 'fulfilled'
      ? (farmerSettled.value.data as { full_name?: string | null } | null)?.full_name
      : null) ?? ''
  ).trim();
  const agroFullName = (
    (agroSettled.status === 'fulfilled'
      ? (agroSettled.value.data as { owner_full_name?: string | null } | null)?.owner_full_name
      : null) ?? ''
  ).trim();
  const vetFullName = (
    (vetSettled.status === 'fulfilled'
      ? (vetSettled.value.data as { full_name?: string | null } | null)?.full_name
      : null) ?? ''
  ).trim();

  const activeRoleFullName =
    role === 'farmer' ? farmerFullName : role === 'agro-chemist' ? agroFullName : vetFullName;
  const otherRoleNames =
    role === 'farmer'
      ? [vetFullName, agroFullName]
      : role === 'agro-chemist'
        ? [farmerFullName, vetFullName]
        : [farmerFullName, agroFullName];

  const sharedFirst = (shared?.first_name ?? '').trim();
  const sharedFull =
    (shared?.full_name && !shared.full_name.includes('@') ? shared.full_name.trim() : '') ||
    [sharedFirst, (shared?.last_name ?? '').trim()].filter(Boolean).join(' ').trim();

  const resolvedFullName = pickRealName(
    [activeRoleFullName, sharedFull, metaFull, ...otherRoleNames],
    email,
  );

  const firstName = extractFirstName(
    [sharedFirst, metaFirst, activeRoleFullName, sharedFull, metaFull, ...otherRoleNames],
    email,
    fallback,
  );

  return { firstName, fullName: resolvedFullName };
}
