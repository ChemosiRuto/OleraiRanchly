import type { DashboardRole } from '@/lib/dashboardAccess';

/**
 * Payment & distribution classification for Olerai Ranchly.
 *
 * - `web_managed_subscription`: Tiered monthly membership managed exclusively
 *   on the Olerai Ranchly website (`/billing`, outside the Android app):
 *     • First 7 days free trial across all 3 dashboards (no card required).
 *     • 1 Dashboard (Farmer, Veterinarian, or Agro-Vet): KSh 100 / month.
 *     • Each additional dashboard add-on: +KSh 50 / month
 *       (2 dashboards = KSh 150 / month; all 3 dashboards = KSh 200 / month).
 *   The Android APK published on Google Play operates strictly as a
 *   login-only consumption companion app (like Netflix) with zero in-app
 *   sign-up/checkout, zero clickable links to external billing, and 0% Google
 *   Play billing commission.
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
export const BASE_DASHBOARD_PRICE_KSH = 100;
export const EXTRA_DASHBOARD_PRICE_KSH = 50;
export const TWO_DASHBOARDS_PRICE_KSH =
  BASE_DASHBOARD_PRICE_KSH + EXTRA_DASHBOARD_PRICE_KSH; // 150
export const ALL_THREE_DASHBOARDS_PRICE_KSH =
  BASE_DASHBOARD_PRICE_KSH + EXTRA_DASHBOARD_PRICE_KSH * 2; // 200

export const ALL_ACCESS_PLAN = {
  id: 'olerai_tiered_workspace_monthly',
  title: 'Workspace Membership',
  roles: ALL_DASHBOARD_ROLES,
  basePriceKsh: BASE_DASHBOARD_PRICE_KSH,
  extraRolePriceKsh: EXTRA_DASHBOARD_PRICE_KSH,
  twoRolesPriceKsh: TWO_DASHBOARDS_PRICE_KSH,
  allThreePriceKsh: ALL_THREE_DASHBOARDS_PRICE_KSH,
  currency: 'KES',
  trialDays: FREE_TRIAL_DAYS,
  classification: 'web_managed_subscription' as const,
  summary:
    'KSh 100/month for your primary workspace (Farmer, Veterinarian, or Agro-Vet), plus KSh 50/month for each additional workspace (KSh 150 for 2 dashboards, KSh 200/month for all 3).',
} as const;

export function normalizeDashboardRoles(
  input: ReadonlyArray<string | null | undefined>,
): DashboardRole[] {
  const validSet = new Set<DashboardRole>();
  for (const raw of input) {
    if (raw === 'farmer' || raw === 'veterinarian' || raw === 'agro-chemist') {
      validSet.add(raw);
    }
  }
  return ALL_DASHBOARD_ROLES.filter((role) => validSet.has(role));
}

export function calculateMonthlyPlanKsh(roles: readonly DashboardRole[]): number {
  const clean = normalizeDashboardRoles(roles);
  if (clean.length === 0) return 0;
  return BASE_DASHBOARD_PRICE_KSH + (clean.length - 1) * EXTRA_DASHBOARD_PRICE_KSH;
}

export function formatDashboardRoleLabel(role: DashboardRole | 'all'): string {
  if (role === 'all') return 'All 3 Dashboards';
  if (role === 'farmer') return 'Farmer';
  if (role === 'veterinarian') return 'Veterinarian';
  return 'Agro-Vet';
}

export function describeSelectedPlan(roles: readonly DashboardRole[]): {
  roles: DashboardRole[];
  count: number;
  totalKsh: number;
  label: string;
  breakdown: string;
} {
  const clean = normalizeDashboardRoles(roles);
  const count = clean.length;
  const totalKsh = calculateMonthlyPlanKsh(clean);

  if (count === 0) {
    return {
      roles: [],
      count: 0,
      totalKsh: 0,
      label: 'Select at least one dashboard',
      breakdown: 'Choose 1 workspace (KSh 100) + KSh 50 per extra workspace',
    };
  }
  if (count === 1) {
    return {
      roles: clean,
      count: 1,
      totalKsh,
      label: `${formatDashboardRoleLabel(clean[0])} Dashboard`,
      breakdown: `KSh ${BASE_DASHBOARD_PRICE_KSH} primary workspace`,
    };
  }
  if (count === 2) {
    return {
      roles: clean,
      count: 2,
      totalKsh,
      label: `${formatDashboardRoleLabel(clean[0])} + ${formatDashboardRoleLabel(clean[1])}`,
      breakdown: `KSh ${BASE_DASHBOARD_PRICE_KSH} base + KSh ${EXTRA_DASHBOARD_PRICE_KSH} add-on`,
    };
  }
  return {
    roles: clean,
    count: 3,
    totalKsh,
    label: 'All 3 Dashboards (Farmer + Veterinarian + Agro-Vet)',
    breakdown: `KSh ${BASE_DASHBOARD_PRICE_KSH} base + KSh ${EXTRA_DASHBOARD_PRICE_KSH} + KSh ${EXTRA_DASHBOARD_PRICE_KSH}`,
  };
}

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
