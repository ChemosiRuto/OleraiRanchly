import type { DashboardRole } from '@/lib/dashboardAccess';

/**
 * Payment & distribution classification for Olerai Ranchly.
 *
 * - `web_managed_subscription`: Single flat all-access membership (KSh 100/month
 *   for all 3 dashboards after the 7-day free trial), managed exclusively on
 *   Olerai Ranchly's separate web billing page.
 *   The Android app published on Google Play operates strictly as a
 *   consumption-only companion app with zero in-app digital purchases, zero
 *   clickable links to external web checkouts, and zero Google Play billing fees.
 * - `physical_goods_offline_service`: Physical agro-vet supplies, livestock
 *   marketplace sales, and in-person / on-farm veterinary consultations settle
 *   directly between buyer and provider outside the app.
 */
export type PaymentClassification =
  | 'web_managed_subscription'
  | 'physical_goods_offline_service';

export const ALL_DASHBOARD_ROLES: readonly DashboardRole[] = [
  'farmer',
  'veterinarian',
  'agro-chemist',
] as const;

export const FREE_TRIAL_DAYS = 7;

export const ALL_ACCESS_PLAN = {
  id: 'olerai_all_access_monthly',
  title: 'All-Access Membership (All 3 Dashboards)',
  roles: ALL_DASHBOARD_ROLES,
  priceKshMonthly: 100,
  currency: 'KES',
  trialDays: FREE_TRIAL_DAYS,
  classification: 'web_managed_subscription' as const,
  summary:
    'One flat KSh 100/month plan unlocks Farmer, Veterinarian, and Agro-Vet workspaces with all features and zero additional charges.',
} as const;

export type PaybillPublicConfig = {
  paybillNumber: string | null;
  businessName: string;
  isLive: boolean;
};

/**
 * Generates a deterministic, human-friendly M-Pesa Paybill Account Reference
 * for an authenticated user (e.g. `OR-C28A31D9`) so manual or Daraja C2B
 * payments reconcile unambiguously to one Supabase user UUID.
 */
export function buildPaybillAccountReference(userId: string): string {
  const cleanHex = userId.replace(/[^a-fA-F0-9]/g, '').toUpperCase().slice(0, 8);
  return cleanHex ? `OR-${cleanHex}` : 'OR-MEMBER';
}

export function getPaybillPublicConfig(): PaybillPublicConfig {
  const rawPaybill = process.env.NEXT_PUBLIC_MPESA_PAYBILL_NUMBER?.trim() || '';
  const paybillNumber = /^\d{4,10}$/.test(rawPaybill) ? rawPaybill : null;
  const businessName =
    process.env.NEXT_PUBLIC_MPESA_BUSINESS_NAME?.trim() || 'Olerai Ranchly';

  return {
    paybillNumber,
    businessName,
    isLive: Boolean(paybillNumber),
  };
}

export function computeMembershipWindow(accessUntil?: string): {
  daysRemaining: number | null;
  formattedDate: string | null;
} {
  if (!accessUntil) return { daysRemaining: null, formattedDate: null };
  const target = new Date(accessUntil);
  if (!Number.isFinite(target.getTime())) {
    return { daysRemaining: null, formattedDate: null };
  }
  const msPerDay = 1000 * 60 * 60 * 24;
  const daysRemaining = Math.max(0, Math.ceil((target.getTime() - Date.now()) / msPerDay));
  const formattedDate = target.toLocaleDateString('en-KE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return { daysRemaining, formattedDate };
}
