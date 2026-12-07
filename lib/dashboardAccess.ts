import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getVerifiedClaims } from '@/lib/supabase/session';

export type DashboardRole = 'farmer' | 'veterinarian' | 'agro-chemist';

export type DashboardAccess = {
  allowed: boolean;
  reason: 'paid' | 'grace' | 'free' | 'payment_required' | 'unauthenticated' | 'invalid_role';
  accessUntil?: string;
};

export async function requireDashboardAccess(role: DashboardRole): Promise<DashboardAccess> {
  const supabase = await createClient();
  if (!supabase) redirect('/login?authError=configuration');

  const { claims, error: claimsError } = await getVerifiedClaims(supabase);
  if (claimsError || !claims) redirect('/login?authError=unauthorized');

  const { data, error } = await supabase.rpc('get_dashboard_access', { p_role: role });
  if (error) redirect('/portal?accessError=entitlement');
  if (!data || typeof data !== 'object') redirect('/portal?accessError=entitlement');

  const access = data as DashboardAccess;
  if (!access.allowed) redirect('/portal?accessRequired=' + role);
  return access;
}
