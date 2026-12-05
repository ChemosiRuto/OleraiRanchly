import type { DashboardRole } from '@/lib/dashboardAccess';

/**
 * Google Play Payments Policy classification for Olerai Ranchly.
 *
 * - `digital_subscription`: Digital workspace SaaS access inside the app.
 *   MUST be purchased via Google Play Billing (Digital Goods API inside TWA)
 *   on Android. Google Play natively supports Safaricom M-Pesa Xpress in Kenya.
 * - `physical_goods_offline_service`: Physical agro-chemist inventory, livestock
 *   marketplace items, and in-person / on-farm veterinary consultations.
 *   MUST NOT use Google Play Billing and may be settled directly between parties
 *   (M-Pesa, Cash, Bank transfer, etc.).
 */
export type PaymentClassification =
  | 'digital_subscription'
  | 'physical_goods_offline_service';

export const PLAY_SUBSCRIPTION_SKUS = {
  farmer: 'olerai_farmer_pro_monthly',
  veterinarian: 'olerai_vet_pro_monthly',
  'agro-chemist': 'olerai_agro_pro_monthly',
  bundleTwo: 'olerai_bundle_2_monthly',
  bundleAll: 'olerai_bundle_all_monthly',
} as const;

export type PlaySubscriptionSku =
  (typeof PLAY_SUBSCRIPTION_SKUS)[keyof typeof PLAY_SUBSCRIPTION_SKUS];

export type BillingPlanSpec = {
  sku: PlaySubscriptionSku;
  title: string;
  roles: DashboardRole[];
  priceKshMonthly: number;
  classification: 'digital_subscription';
  billingPeriod: 'P1M';
  trialNote: string;
};

export const BILLING_PLANS: readonly BillingPlanSpec[] = [
  {
    sku: PLAY_SUBSCRIPTION_SKUS.farmer,
    title: 'Farmer Pro',
    roles: ['farmer'],
    priceKshMonthly: 100,
    classification: 'digital_subscription',
    billingPeriod: 'P1M',
    trialNote: 'Core Farmer tier remains available free after the 40-day starter window.',
  },
  {
    sku: PLAY_SUBSCRIPTION_SKUS.veterinarian,
    title: 'Veterinarian Pro',
    roles: ['veterinarian'],
    priceKshMonthly: 100,
    classification: 'digital_subscription',
    billingPeriod: 'P1M',
    trialNote: 'Includes 40 days of introductory workspace access for new accounts.',
  },
  {
    sku: PLAY_SUBSCRIPTION_SKUS['agro-chemist'],
    title: 'Agro-Vet Pro',
    roles: ['agro-chemist'],
    priceKshMonthly: 100,
    classification: 'digital_subscription',
    billingPeriod: 'P1M',
    trialNote: 'Includes 40 days of introductory workspace access for new accounts.',
  },
  {
    sku: PLAY_SUBSCRIPTION_SKUS.bundleTwo,
    title: 'Dual-Role Bundle (Any 2 Roles)',
    roles: ['farmer', 'veterinarian'],
    priceKshMonthly: 150,
    classification: 'digital_subscription',
    billingPeriod: 'P1M',
    trialNote: 'First role KSh 100/month + second role KSh 50/month.',
  },
  {
    sku: PLAY_SUBSCRIPTION_SKUS.bundleAll,
    title: 'All-Access Bundle (All 3 Roles)',
    roles: ['farmer', 'veterinarian', 'agro-chemist'],
    priceKshMonthly: 200,
    classification: 'digital_subscription',
    billingPeriod: 'P1M',
    trialNote: 'Unlocks Farmer, Veterinarian, and Agro-Vet workspaces.',
  },
] as const;

export const ALLOWED_PLAY_SKUS = new Set<string>(Object.values(PLAY_SUBSCRIPTION_SKUS));

export const GOOGLE_PLAY_BILLING_METHOD = 'https://play.google.com/billing';

export interface DigitalGoodsPrice {
  currency: string;
  value: string;
}

export interface DigitalGoodsItemDetails {
  itemId: string;
  title: string;
  price: DigitalGoodsPrice;
  description?: string;
  subscriptionPeriod?: string;
  freeTrialPeriod?: string;
}

export interface DigitalGoodsPurchaseDetails {
  itemId: string;
  purchaseToken: string;
}

export interface DigitalGoodsService {
  getDetails(itemIds: string[]): Promise<DigitalGoodsItemDetails[]>;
  listPurchases(): Promise<DigitalGoodsPurchaseDetails[]>;
  listPurchaseHistory?(): Promise<DigitalGoodsPurchaseDetails[]>;
  consume?(purchaseToken: string): Promise<void>;
}

declare global {
  interface Window {
    getDigitalGoodsService?: (serviceProvider: string) => Promise<DigitalGoodsService>;
  }
}

export function isRunningInAndroidTwa(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  return (
    document.referrer.startsWith('android-app://') ||
    typeof window.getDigitalGoodsService === 'function'
  );
}

/**
 * Connects to Google Play Billing via the W3C Digital Goods API when the PWA
 * is running inside an Android Trusted Web Activity (TWA) distributed via Google Play.
 * Returns `null` in standard web browsers where Play Billing is unavailable.
 */
export async function getPlayDigitalGoodsService(): Promise<DigitalGoodsService | null> {
  if (typeof window === 'undefined' || typeof window.getDigitalGoodsService !== 'function') {
    return null;
  }
  try {
    return await window.getDigitalGoodsService(GOOGLE_PLAY_BILLING_METHOD);
  } catch {
    return null;
  }
}

export async function fetchPlaySubscriptionDetails(
  skus: string[] = Object.values(PLAY_SUBSCRIPTION_SKUS),
): Promise<DigitalGoodsItemDetails[]> {
  const service = await getPlayDigitalGoodsService();
  if (!service) return [];
  try {
    return await service.getDetails(skus);
  } catch {
    return [];
  }
}

export function getRolesForPlaySku(sku: string, requestedRole?: DashboardRole): DashboardRole[] {
  switch (sku) {
    case PLAY_SUBSCRIPTION_SKUS.farmer:
      return ['farmer'];
    case PLAY_SUBSCRIPTION_SKUS.veterinarian:
      return ['veterinarian'];
    case PLAY_SUBSCRIPTION_SKUS['agro-chemist']:
      return ['agro-chemist'];
    case PLAY_SUBSCRIPTION_SKUS.bundleAll:
      return ['farmer', 'veterinarian', 'agro-chemist'];
    case PLAY_SUBSCRIPTION_SKUS.bundleTwo:
      return requestedRole ? [requestedRole] : ['farmer', 'veterinarian'];
    default:
      return [];
  }
}
