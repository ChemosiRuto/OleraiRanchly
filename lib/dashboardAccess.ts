import { redirect } from 'next/navigation';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { getVerifiedClaims } from '@/lib/supabase/session';
import { resolveDashboardFirstName } from '@/lib/userDisplayNameServer';

export type DashboardRole = 'farmer' | 'veterinarian' | 'agro-chemist';

export type DashboardAccess = {
  allowed: boolean;
  reason:
    | 'lifetime'
    | 'paid'
    | 'grace'
    | 'free'
    | 'payment_required'
    | 'unauthenticated'
    | 'invalid_role';
  isLifetime?: boolean;
  accessUntil?: string | null;
};

export type DashboardPageContext = {
  access: DashboardAccess;
  email: string;
  firstName: string;
  fullName: string;
};

export function isPrelaunchFreeAccessEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  const raw = process.env.PRELAUNCH_FREE_ACCESS_EMAILS ?? '';
  if (!raw.trim()) return false;
  return raw
    .split(/[\s,;]+/)
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
    .includes(normalized);
}

export function getPrelaunchFreeAccess(): DashboardAccess {
  return { allowed: true, reason: 'free' };
}

export async function requireDashboardAccess(role: DashboardRole): Promise<DashboardAccess> {
  const supabase = await createClient();
  if (!supabase) redirect('/login?authError=configuration');

  const { claims, error: claimsError } = await getVerifiedClaims(supabase);
  if (claimsError || !claims) redirect('/login?authError=unauthorized');

  const claimEmail = typeof claims.email === 'string' ? claims.email : null;
  if (isPrelaunchFreeAccessEmail(claimEmail)) {
    return getPrelaunchFreeAccess();
  }

  const { data, error } = await supabase.rpc('get_dashboard_access', { p_role: role });
  if (error) redirect('/portal?accessError=entitlement');
  if (!data || typeof data !== 'object') redirect('/portal?accessError=entitlement');

  const access = data as DashboardAccess;
  if (!access.allowed) redirect('/portal?accessRequired=' + role);
  return access;
}

/**
 * Loads authenticated claims once, then runs entitlement verification and user
 * display-name resolution in parallel to eliminate sequential SSR waterfalls.
 */
export async function loadDashboardPageContext(role: DashboardRole): Promise<DashboardPageContext> {
  if (!getSupabasePublicConfig()) redirect('/login?authError=configuration');

  const supabase = await createClient();
  if (!supabase) redirect('/login?authError=configuration');

  const { claims, error: claimsError } = await getVerifiedClaims(supabase);
  if (claimsError || !claims) redirect('/login?authError=unauthorized');

  const claimEmail = typeof claims.email === 'string' ? claims.email : null;
  const isPrelaunchFree = isPrelaunchFreeAccessEmail(claimEmail);
  const fallbackEmail =
    role === 'farmer' ? 'Farmer' : role === 'veterinarian' ? 'Veterinarian' : 'Agro-Vet';
  const email = claimEmail && claimEmail.length > 0 ? claimEmail : fallbackEmail;
  const userId = typeof claims.sub === 'string' ? claims.sub : null;
  const userMetadata =
    claims.user_metadata && typeof claims.user_metadata === 'object'
      ? (claims.user_metadata as Record<string, unknown>)
      : null;

  const [accessSettled, displayNameSettled] = await Promise.allSettled([
    isPrelaunchFree
      ? Promise.resolve({ data: getPrelaunchFreeAccess(), error: null })
      : supabase.rpc('get_dashboard_access', { p_role: role }),
    resolveDashboardFirstName(supabase, email, role, { userId, userMetadata }),
  ]);

  if (
    accessSettled.status !== 'fulfilled' ||
    accessSettled.value.error ||
    !accessSettled.value.data ||
    typeof accessSettled.value.data !== 'object'
  ) {
    redirect('/portal?accessError=entitlement');
  }

  const access = accessSettled.value.data as DashboardAccess;
  if (!access.allowed) {
    redirect('/portal?accessRequired=' + role);
  }

  const fallbackFirstName =
    role === 'farmer' ? 'Farmer' : role === 'veterinarian' ? 'Doctor' : 'Agro-Vet';
  const displayName =
    displayNameSettled.status === 'fulfilled'
      ? displayNameSettled.value
      : { firstName: fallbackFirstName, fullName: '' };

  return {
    access,
    email,
    firstName: displayName.firstName,
    fullName: displayName.fullName,
  };
}
