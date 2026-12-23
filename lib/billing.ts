import type { DashboardRole } from '@/lib/dashboardAccess';

/**
 * Payment & distribution classification for OleraiRanchly.
 *
 * - `web_managed_subscription`: Flexible web-only plans managed exclusively on
 *   the OleraiRanchly website (`/billing`, outside the Android app):
 *     • First 7 days free trial across all 3 dashboards (no card required).
 *     • Monthly (30 days):  KSh 100 (1 role) · KSh 150 (2 roles) · KSh 200 (all 3).
 *     • Annual (365 days):  KSh 1,000 (1 role) · KSh 1,500 (2 roles) · KSh 2,000 (all 3) — 2 months free.
 *     • One-Time Lifetime:  KSh 2,500 (1 role) · KSh 3,500 (2 roles) · KSh 4,500 (all 3) — pay once, own forever
 *       (+KSh 1,000 per additional dashboard when upgrading an existing Lifetime account).
 *   Payment rails on the web: Safaricom M-Pesa Paybill (`OLERAIRANCHLY`) and
 *   Direct Bank / PesaLink Transfer.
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

export type BillingCycle = 'monthly' | 'annual' | 'lifetime';
export type PaymentChannel = 'mpesa_paybill' | 'bank_pesalink';

export const ALL_DASHBOARD_ROLES: readonly DashboardRole[] = [
  'farmer',
  'veterinarian',
  'agro-chemist',
] as const;

export const ALL_BILLING_CYCLES: readonly BillingCycle[] = [
  'monthly',
  'annual',
  'lifetime',
] as const;

export const FREE_TRIAL_DAYS = 7;

// Monthly (30 days)
export const BASE_DASHBOARD_PRICE_KSH = 100;
export const EXTRA_DASHBOARD_PRICE_KSH = 50;
export const TWO_DASHBOARDS_PRICE_KSH =
  BASE_DASHBOARD_PRICE_KSH + EXTRA_DASHBOARD_PRICE_KSH; // 150
export const ALL_THREE_DASHBOARDS_PRICE_KSH =
  BASE_DASHBOARD_PRICE_KSH + EXTRA_DASHBOARD_PRICE_KSH * 2; // 200

// Annual Pass (365 days — 10x monthly = 2 months free / ~17% off)
export const ANNUAL_BASE_PRICE_KSH = 1000;
export const ANNUAL_EXTRA_ROLE_PRICE_KSH = 500;
export const ANNUAL_TWO_DASHBOARDS_PRICE_KSH =
  ANNUAL_BASE_PRICE_KSH + ANNUAL_EXTRA_ROLE_PRICE_KSH; // 1,500
export const ANNUAL_ALL_THREE_PRICE_KSH =
  ANNUAL_BASE_PRICE_KSH + ANNUAL_EXTRA_ROLE_PRICE_KSH * 2; // 2,000

// One-Time Lifetime Founding License (Permanent — pay once, never pay again)
export const LIFETIME_BASE_PRICE_KSH = 2500;
export const LIFETIME_EXTRA_ROLE_PRICE_KSH = 1000;
export const LIFETIME_TWO_DASHBOARDS_PRICE_KSH =
  LIFETIME_BASE_PRICE_KSH + LIFETIME_EXTRA_ROLE_PRICE_KSH; // 3,500
export const LIFETIME_ALL_THREE_PRICE_KSH =
  LIFETIME_BASE_PRICE_KSH + LIFETIME_EXTRA_ROLE_PRICE_KSH * 2; // 4,500
export const LIFETIME_PERIOD_DAYS = 36500;

export const BILLING_CYCLE_META: Record<
  BillingCycle,
  {
    id: BillingCycle;
    title: string;
    shortTitle: string;
    badge: string | null;
    cadenceLabel: string;
    periodDays: number;
    tagline: string;
    basePriceKsh: number;
    extraRolePriceKsh: number;
  }
> = {
  monthly: {
    id: 'monthly',
    title: 'Monthly',
    shortTitle: 'Monthly',
    badge: null,
    cadenceLabel: '/ 30 days',
    periodDays: 30,
    tagline: 'Flexible pay-as-you-go with zero auto-renewal.',
    basePriceKsh: BASE_DASHBOARD_PRICE_KSH,
    extraRolePriceKsh: EXTRA_DASHBOARD_PRICE_KSH,
  },
  annual: {
    id: 'annual',
    title: 'Annual Pass',
    shortTitle: 'Annual',
    badge: '2 months free',
    cadenceLabel: '/ year',
    periodDays: 365,
    tagline: 'One payment for 12 full months — save 17%.',
    basePriceKsh: ANNUAL_BASE_PRICE_KSH,
    extraRolePriceKsh: ANNUAL_EXTRA_ROLE_PRICE_KSH,
  },
  lifetime: {
    id: 'lifetime',
    title: 'One-Time Lifetime',
    shortTitle: 'One-Time Lifetime',
    badge: 'Pay once · Forever',
    cadenceLabel: 'one-time · never expires',
    periodDays: LIFETIME_PERIOD_DAYS,
    tagline: 'Founding License — pay once and own forever with zero renewals.',
    basePriceKsh: LIFETIME_BASE_PRICE_KSH,
    extraRolePriceKsh: LIFETIME_EXTRA_ROLE_PRICE_KSH,
  },
};

export const ALL_ACCESS_PLAN = {
  id: 'olerai_tiered_workspace_plans',
  title: 'Workspace Membership',
  roles: ALL_DASHBOARD_ROLES,
  basePriceKsh: BASE_DASHBOARD_PRICE_KSH,
  extraRolePriceKsh: EXTRA_DASHBOARD_PRICE_KSH,
  twoRolesPriceKsh: TWO_DASHBOARDS_PRICE_KSH,
  allThreePriceKsh: ALL_THREE_DASHBOARDS_PRICE_KSH,
  annualBasePriceKsh: ANNUAL_BASE_PRICE_KSH,
  annualAllThreePriceKsh: ANNUAL_ALL_THREE_PRICE_KSH,
  lifetimeBasePriceKsh: LIFETIME_BASE_PRICE_KSH,
  lifetimeAllThreePriceKsh: LIFETIME_ALL_THREE_PRICE_KSH,
  currency: 'KES',
  trialDays: FREE_TRIAL_DAYS,
  classification: 'web_managed_subscription' as const,
  summary:
    'Flexible Monthly (KSh 100–200), Annual Pass (KSh 1,000–2,000, 2 months free), or One-Time Lifetime License (KSh 2,500–4,500, pay once forever) across Farmer, Veterinarian, and Agro-Vet.',
} as const;

export function normalizeBillingCycle(raw: unknown): BillingCycle {
  if (raw === 'annual' || raw === 'lifetime' || raw === 'monthly') {
    return raw;
  }
  return 'monthly';
}

export function normalizePaymentChannel(raw: unknown): PaymentChannel {
  if (raw === 'bank_pesalink' || raw === 'mpesa_paybill') {
    return raw;
  }
  return 'mpesa_paybill';
}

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
  return calculatePlanPriceKsh(roles, 'monthly');
}

export function calculatePlanPriceKsh(
  roles: readonly DashboardRole[],
  cycle: BillingCycle,
  existingLifetimeRoles: readonly DashboardRole[] = [],
): number {
  const clean = normalizeDashboardRoles(roles);
  if (clean.length === 0) return 0;

  if (cycle === 'lifetime') {
    const owned = new Set(normalizeDashboardRoles(existingLifetimeRoles));
    const newRoles = clean.filter((role) => !owned.has(role));
    if (owned.size > 0) {
      // Fair Founding upgrade: only pay +KSh 1,000 per newly added Lifetime dashboard
      if (newRoles.length === 0) return 0;
      return newRoles.length * LIFETIME_EXTRA_ROLE_PRICE_KSH;
    }
    return LIFETIME_BASE_PRICE_KSH + (clean.length - 1) * LIFETIME_EXTRA_ROLE_PRICE_KSH;
  }

  const meta = BILLING_CYCLE_META[cycle];
  return meta.basePriceKsh + (clean.length - 1) * meta.extraRolePriceKsh;
}

export function getCyclePeriodDays(cycle: BillingCycle): number {
  return BILLING_CYCLE_META[cycle].periodDays;
}

export function formatDashboardRoleLabel(role: DashboardRole | 'all'): string {
  if (role === 'all') return 'All 3 Dashboards';
  if (role === 'farmer') return 'Farmer';
  if (role === 'veterinarian') return 'Veterinarian';
  return 'Agro-Vet';
}

export function formatBillingCycleLabel(cycle: BillingCycle | string | null | undefined): string {
  if (cycle === 'lifetime') return 'One-Time Lifetime';
  if (cycle === 'annual') return 'Annual Pass';
  return 'Monthly';
}

export function formatPaymentChannelLabel(
  channel: PaymentChannel | string | null | undefined,
): string {
  if (channel === 'bank_pesalink') return 'Bank / PesaLink';
  return 'M-Pesa Paybill';
}

export function describeSelectedPlan(
  roles: readonly DashboardRole[],
  cycle: BillingCycle = 'monthly',
  existingLifetimeRoles: readonly DashboardRole[] = [],
): {
  roles: DashboardRole[];
  count: number;
  cycle: BillingCycle;
  periodDays: number;
  totalKsh: number;
  cadenceLabel: string;
  label: string;
  breakdown: string;
  savingsNote: string | null;
  isLifetimeUpgrade: boolean;
  upgradableRoles: DashboardRole[];
} {
  const clean = normalizeDashboardRoles(roles);
  const count = clean.length;
  const meta = BILLING_CYCLE_META[cycle];
  const ownedLifetime = new Set(normalizeDashboardRoles(existingLifetimeRoles));
  const upgradableRoles =
    cycle === 'lifetime' ? clean.filter((role) => !ownedLifetime.has(role)) : clean;
  const isLifetimeUpgrade = cycle === 'lifetime' && ownedLifetime.size > 0;
  const totalKsh = calculatePlanPriceKsh(clean, cycle, existingLifetimeRoles);

  const monthlyEquivalent = calculatePlanPriceKsh(clean, 'monthly');
  let savingsNote: string | null = null;
  if (cycle === 'annual' && count > 0) {
    const annualFull = monthlyEquivalent * 12;
    const saved = Math.max(0, annualFull - totalKsh);
    savingsNote = `Save KSh ${saved.toLocaleString('en-KE')} vs monthly (2 months free)`;
  } else if (cycle === 'lifetime' && count > 0) {
    savingsNote = isLifetimeUpgrade
      ? upgradableRoles.length > 0
        ? `Founding upgrade: +KSh ${LIFETIME_EXTRA_ROLE_PRICE_KSH.toLocaleString('en-KE')} per newly added workspace`
        : 'All selected dashboards already have Lifetime access'
      : 'Pay once — never pay monthly fees again';
  }

  if (count === 0) {
    return {
      roles: [],
      count: 0,
      cycle,
      periodDays: meta.periodDays,
      totalKsh: 0,
      cadenceLabel: meta.cadenceLabel,
      label: 'Select at least one dashboard',
      breakdown: `Choose 1 workspace (KSh ${meta.basePriceKsh.toLocaleString('en-KE')}) + KSh ${meta.extraRolePriceKsh.toLocaleString('en-KE')} per extra workspace`,
      savingsNote: null,
      isLifetimeUpgrade: false,
      upgradableRoles: [],
    };
  }

  const label =
    count === 1
      ? `${formatDashboardRoleLabel(clean[0])} Dashboard`
      : count === 2
        ? `${formatDashboardRoleLabel(clean[0])} + ${formatDashboardRoleLabel(clean[1])}`
        : 'All 3 Dashboards (Farmer + Veterinarian + Agro-Vet)';

  let breakdown: string;
  if (isLifetimeUpgrade) {
    breakdown =
      upgradableRoles.length > 0
        ? `Lifetime add-on: ${upgradableRoles.map((r) => formatDashboardRoleLabel(r)).join(' + ')} (+KSh ${LIFETIME_EXTRA_ROLE_PRICE_KSH.toLocaleString('en-KE')} each)`
        : 'Selected workspace(s) already unlocked permanently';
  } else if (count === 1) {
    breakdown = `KSh ${meta.basePriceKsh.toLocaleString('en-KE')} primary workspace`;
  } else if (count === 2) {
    breakdown = `KSh ${meta.basePriceKsh.toLocaleString('en-KE')} base + KSh ${meta.extraRolePriceKsh.toLocaleString('en-KE')} add-on`;
  } else {
    breakdown = `KSh ${meta.basePriceKsh.toLocaleString('en-KE')} base + KSh ${meta.extraRolePriceKsh.toLocaleString('en-KE')} + KSh ${meta.extraRolePriceKsh.toLocaleString('en-KE')}`;
  }

  return {
    roles: clean,
    count,
    cycle,
    periodDays: meta.periodDays,
    totalKsh,
    cadenceLabel: meta.cadenceLabel,
    label,
    breakdown,
    savingsNote,
    isLifetimeUpgrade,
    upgradableRoles,
  };
}

export type PaybillPublicConfig = {
  paybillNumber: string | null;
  businessName: string;
  isLive: boolean;
};

export type BankTransferPublicConfig = {
  bankName: string | null;
  accountName: string;
  accountNumber: string | null;
  branchName: string | null;
  bankPaybill: string | null;
  isLive: boolean;
};

/**
 * Generates a deterministic, human-friendly payment Account Reference
 * for an authenticated user (e.g. `OR-C28A31D9`) so M-Pesa Paybill, Daraja C2B,
 * and Bank/PesaLink transfers reconcile unambiguously to one Supabase user UUID.
 */
export function buildPaybillAccountReference(userId: string): string {
  const cleanHex = userId.replace(/[^a-fA-F0-9]/g, '').toUpperCase().slice(0, 8);
  return cleanHex ? `OR-${cleanHex}` : 'OR-MEMBER';
}

export function getPaybillPublicConfig(): PaybillPublicConfig {
  const rawPaybill = process.env.NEXT_PUBLIC_MPESA_PAYBILL_NUMBER?.trim() || '';
  const paybillNumber = /^\d{4,10}$/.test(rawPaybill) ? rawPaybill : null;
  const businessName =
    process.env.NEXT_PUBLIC_MPESA_BUSINESS_NAME?.trim() || 'OleraiRanchly';

  return {
    paybillNumber,
    businessName,
    isLive: Boolean(paybillNumber),
  };
}

export function getBankTransferPublicConfig(): BankTransferPublicConfig {
  const bankName = process.env.NEXT_PUBLIC_BANK_NAME?.trim() || null;
  const accountName =
    process.env.NEXT_PUBLIC_BANK_ACCOUNT_NAME?.trim() ||
    process.env.NEXT_PUBLIC_MPESA_BUSINESS_NAME?.trim() ||
    'OleraiRanchly';
  const rawAccountNumber = process.env.NEXT_PUBLIC_BANK_ACCOUNT_NUMBER?.trim() || '';
  const accountNumber = /^[A-Za-z0-9\- ]{6,30}$/.test(rawAccountNumber)
    ? rawAccountNumber
    : null;
  const branchName = process.env.NEXT_PUBLIC_BANK_BRANCH?.trim() || null;
  const rawBankPaybill = process.env.NEXT_PUBLIC_BANK_PAYBILL?.trim() || '';
  const bankPaybill = /^\d{4,10}$/.test(rawBankPaybill) ? rawBankPaybill : null;

  return {
    bankName,
    accountName,
    accountNumber,
    branchName,
    bankPaybill,
    isLive: Boolean(bankName && accountNumber),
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
  // Treat far-future sentinel timestamps (year >= 2100) as permanent lifetime access
  if (target.getUTCFullYear() >= 2100) {
    return { daysRemaining: null, formattedDate: 'Never expires' };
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
