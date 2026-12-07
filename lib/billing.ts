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
