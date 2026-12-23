import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Clock, Crown, ShieldCheck } from 'lucide-react';
import BrandLogo from '@/components/brand/BrandLogo';
import BillingClient, {
  type PaymentClaimRecord,
  type RoleAccessSummary,
} from '@/components/billing/BillingClient';
import { ANDROID_APP_COOKIE, isAndroidAppRequest } from '@/lib/appMode';
import {
  ALL_DASHBOARD_ROLES,
  ALL_THREE_DASHBOARDS_PRICE_KSH,
  ANNUAL_BASE_PRICE_KSH,
  BASE_DASHBOARD_PRICE_KSH,
  LIFETIME_ALL_THREE_PRICE_KSH,
  LIFETIME_BASE_PRICE_KSH,
  buildPaybillAccountReference,
  computeMembershipWindow,
  formatDashboardRoleLabel,
  getBankTransferPublicConfig,
  getPaybillPublicConfig,
  normalizeBillingCycle,
  normalizeDashboardRoles,
} from '@/lib/billing';
import {
  getPrelaunchFreeAccess,
  isPrelaunchFreeAccessEmail,
  type DashboardAccess,
  type DashboardRole,
} from '@/lib/dashboardAccess';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Membership & Web Billing | OleraiRanchly',
  description:
    'Choose Monthly (KSh 100–200), Annual Pass (KSh 1,000–2,000, 2 months free), or One-Time Lifetime License (KSh 2,500–4,500) via M-Pesa Paybill or Bank/PesaLink.',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{
    source?: string | string[];
    add?: string | string[];
    cycle?: string | string[];
  }>;
}) {
  const [params, cookieStore, headerStore] = await Promise.all([
    searchParams,
    cookies(),
    headers(),
  ]);

  const isAndroidApp = isAndroidAppRequest({
    cookieValue: cookieStore.get(ANDROID_APP_COOKIE)?.value,
    sourceParam: params.source,
    requestedWith: headerStore.get('x-requested-with'),
    referer: headerStore.get('referer'),
    userAgent: headerStore.get('user-agent'),
  });

  // Strict Google Play Payments compliance: never show external billing checkout
  // or payment links inside the Android app wrapper.
  if (isAndroidApp) {
    return (
      <main className="flex min-h-dvh flex-col bg-[#F1F2EB] text-zinc-950">
        <header className="border-b border-zinc-200 bg-[#FCFBF7]">
          <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
            <Link href="/portal" aria-label="OleraiRanchly portal" className="flex items-center">
              <BrandLogo theme="light" size={38} priority showTagline />
            </Link>
            <Link
              href="/portal"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-sm border border-zinc-300 bg-white px-3 text-xs font-semibold text-zinc-800"
            >
              <ArrowLeft aria-hidden="true" className="size-3.5" /> Back to portal
            </Link>
          </div>
        </header>

        <div className="mx-auto flex w-full max-w-xl flex-1 items-center px-4 py-12">
          <div className="w-full rounded-md border border-zinc-200 bg-[#FCFBF7] p-6 shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#004700]">
              Account Access
            </p>
            <h1 className="mt-2 text-2xl font-bold text-zinc-950">
              In-app purchases are not available here
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600">
              This Android app is a login-only companion app for existing OleraiRanchly accounts.
              Subscriptions and one-time workspace licenses cannot be purchased inside the Android
              app.
            </p>
            <Link
              href="/portal"
              className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-sm bg-[#063D2D] px-4 text-xs font-bold uppercase tracking-[0.06em] text-white"
            >
              <ArrowLeft aria-hidden="true" className="size-4" /> Return to workspaces
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (!getSupabasePublicConfig()) redirect('/login?authError=configuration');

  const supabase = await createClient();
  if (!supabase) redirect('/login?authError=configuration');

  const { data: userData, error } = await supabase.auth.getUser();
  if (error || !userData.user) redirect('/login?authError=unauthorized&next=%2Fbilling');

  const userId = userData.user.id;
  const email = userData.user.email ?? '';
  const isPrelaunchFree = isPrelaunchFreeAccessEmail(email);
  const accountReference = buildPaybillAccountReference(userId);
  const paybillConfig = getPaybillPublicConfig();
  const bankConfig = getBankTransferPublicConfig();

  const loadClaims = async (): Promise<PaymentClaimRecord[]> => {
    if (!userId) return [];
    const v2 = await supabase
      .from('subscription_payment_claims')
      .select(
        'id, account_reference, payment_channel, paybill_number, billing_cycle, selected_roles, mpesa_receipt, payer_phone, amount_ksh, period_days, status, kra_etims_invoice_no, submitted_at, verified_at',
      )
      .eq('owner_id', userId)
      .order('submitted_at', { ascending: false })
      .limit(20);
    if (!v2.error && Array.isArray(v2.data)) {
      return v2.data as PaymentClaimRecord[];
    }
    if (v2.error && (v2.error.code === '42703' || v2.error.code === 'PGRST204')) {
      const legacy = await supabase
        .from('subscription_payment_claims')
        .select(
          'id, account_reference, payment_channel, paybill_number, selected_roles, mpesa_receipt, payer_phone, amount_ksh, period_days, status, kra_etims_invoice_no, submitted_at, verified_at',
        )
        .eq('owner_id', userId)
        .order('submitted_at', { ascending: false })
        .limit(20);
      if (!legacy.error && Array.isArray(legacy.data)) {
        return legacy.data as PaymentClaimRecord[];
      }
    }
    return [];
  };

  const freeResult = { data: getPrelaunchFreeAccess(), error: null };
  const [farmerSettled, vetSettled, agroSettled, claimsSettled] = await Promise.allSettled([
    isPrelaunchFree
      ? Promise.resolve(freeResult)
      : supabase.rpc('get_dashboard_access', { p_role: 'farmer' }),
    isPrelaunchFree
      ? Promise.resolve(freeResult)
      : supabase.rpc('get_dashboard_access', { p_role: 'veterinarian' }),
    isPrelaunchFree
      ? Promise.resolve(freeResult)
      : supabase.rpc('get_dashboard_access', { p_role: 'agro-chemist' }),
    loadClaims(),
  ]);

  const farmerRes =
    farmerSettled.status === 'fulfilled'
      ? farmerSettled.value
      : { data: null, error: farmerSettled.reason };
  const vetRes =
    vetSettled.status === 'fulfilled'
      ? vetSettled.value
      : { data: null, error: vetSettled.reason };
  const agroRes =
    agroSettled.status === 'fulfilled'
      ? agroSettled.value
      : { data: null, error: agroSettled.reason };
  const initialClaims: PaymentClaimRecord[] =
    claimsSettled.status === 'fulfilled' ? claimsSettled.value : [];

  const mapAccess = (
    role: DashboardRole,
    res: { data: unknown; error: unknown },
  ): RoleAccessSummary => {
    const parsed =
      !res.error && res.data && typeof res.data === 'object' ? (res.data as DashboardAccess) : null;
    return {
      role,
      allowed: Boolean(parsed?.allowed),
      reason: parsed?.reason ?? 'payment_required',
      isLifetime: Boolean(parsed?.isLifetime || parsed?.reason === 'lifetime'),
      accessUntil: parsed?.accessUntil ?? undefined,
    };
  };

  const roleAccess: RoleAccessSummary[] = [
    mapAccess('farmer', farmerRes),
    mapAccess('veterinarian', vetRes),
    mapAccess('agro-chemist', agroRes),
  ];

  const lifetimeRoles = roleAccess
    .filter((r) => r.allowed && (r.reason === 'lifetime' || r.isLifetime))
    .map((r) => r.role);
  const freeRoles = roleAccess.filter((r) => r.allowed && r.reason === 'free').map((r) => r.role);
  const paidRoles = roleAccess.filter((r) => r.allowed && r.reason === 'paid').map((r) => r.role);
  const trialRoles = roleAccess
    .filter(
      (r) =>
        r.allowed &&
        r.reason !== 'paid' &&
        r.reason !== 'free' &&
        r.reason !== 'lifetime' &&
        !r.isLifetime,
    )
    .map((r) => r.role);

  const requestedAdd = Array.isArray(params.add) ? params.add[0] : params.add;
  const requestedCycle = Array.isArray(params.cycle) ? params.cycle[0] : params.cycle;
  const initialCycle = requestedCycle ? normalizeBillingCycle(requestedCycle) : 'monthly';

  const initialSelectedRoles = normalizeDashboardRoles([
    ...lifetimeRoles,
    ...paidRoles,
    ...(requestedAdd ? [requestedAdd] : []),
  ]);
  const fallbackSelectedRoles: DashboardRole[] =
    initialSelectedRoles.length > 0 ? initialSelectedRoles : ['farmer'];

  const firstAccessWithDate =
    roleAccess.find((r) => r.allowed && r.reason === 'paid' && r.accessUntil) ??
    roleAccess.find((r) => r.allowed && r.accessUntil) ??
    roleAccess.find((r) => r.accessUntil);
  const { formattedDate: accessUntilLabel } = computeMembershipWindow(
    firstAccessWithDate?.accessUntil,
  );

  const activePaidRoles = normalizeDashboardRoles([...lifetimeRoles, ...paidRoles]);
  const activePaidSummary =
    activePaidRoles.length === ALL_DASHBOARD_ROLES.length
      ? 'All 3 Dashboards'
      : activePaidRoles.map((r) => formatDashboardRoleLabel(r)).join(' + ');

  return (
    <main className="flex min-h-dvh flex-col bg-[#F1F2EB] text-zinc-950">
      <header className="border-b border-zinc-200 bg-[#FCFBF7]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/portal" aria-label="OleraiRanchly portal" className="flex items-center">
            <BrandLogo theme="light" size={40} priority showTagline />
          </Link>
          <Link
            href="/portal#workspaces"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-sm border border-zinc-300 bg-white px-3 text-xs font-semibold text-zinc-800 transition-colors hover:border-[#004700] hover:text-[#004700]"
          >
            <ArrowLeft aria-hidden="true" className="size-3.5" /> Back to portal
          </Link>
        </div>
      </header>

      <div className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <section className="rounded-md bg-[#063D2D] p-5 text-white sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#F3C96A]">
                OleraiRanchly · WEB MEMBERSHIP &amp; LIFETIME LICENSES
              </p>
              <h1 className="mt-2 text-2xl font-bold sm:text-3xl">
                {freeRoles.length > 0
                  ? 'Pre-Launch Free Access: All 3 Dashboards'
                  : lifetimeRoles.length === ALL_DASHBOARD_ROLES.length
                    ? 'Founding Lifetime Access: All 3 Dashboards'
                    : lifetimeRoles.length > 0
                      ? `Lifetime License: ${lifetimeRoles.map((r) => formatDashboardRoleLabel(r)).join(' + ')}`
                      : paidRoles.length > 0
                        ? `Active plan: ${activePaidSummary}`
                        : trialRoles.length > 0
                          ? 'Your 7-day free trial is active'
                          : 'Choose how you want to pay — Monthly, Annual, or One-Time'}
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-emerald-50/80">
                Signed in as <strong className="text-white">{email}</strong>. Choose{' '}
                <strong>Monthly</strong> (from KSh {BASE_DASHBOARD_PRICE_KSH}–
                {ALL_THREE_DASHBOARDS_PRICE_KSH}), <strong>Annual Pass</strong> (from KSh{' '}
                {ANNUAL_BASE_PRICE_KSH.toLocaleString('en-KE')}/yr with 2 months free), or{' '}
                <strong>One-Time Lifetime</strong> (KSh{' '}
                {LIFETIME_BASE_PRICE_KSH.toLocaleString('en-KE')}–
                {LIFETIME_ALL_THREE_PRICE_KSH.toLocaleString('en-KE')} once — own forever). Active
                workspaces sync automatically to your Android app login.
              </p>
            </div>

            <div className="rounded-sm border border-white/20 bg-[#042B20]/80 px-4 py-3 text-xs">
              <div className="flex items-center gap-2 font-bold text-[#F3C96A]">
                {freeRoles.length > 0 ? (
                  <>
                    <CheckCircle2 aria-hidden="true" className="size-4" /> Pre-Launch Free Plan
                  </>
                ) : lifetimeRoles.length > 0 ? (
                  <>
                    <Crown aria-hidden="true" className="size-4" /> {lifetimeRoles.length}/3
                    Lifetime Licensed
                  </>
                ) : paidRoles.length > 0 ? (
                  <>
                    <CheckCircle2 aria-hidden="true" className="size-4" /> {paidRoles.length}/3
                    Dashboards Active
                  </>
                ) : trialRoles.length > 0 ? (
                  <>
                    <Clock aria-hidden="true" className="size-4" /> 7-Day Free Trial
                  </>
                ) : (
                  <>
                    <ShieldCheck aria-hidden="true" className="size-4" /> Plan Required
                  </>
                )}
              </div>
              {freeRoles.length > 0 ? (
                <p className="mt-1 text-emerald-100/80">Unrestricted access during testing</p>
              ) : lifetimeRoles.length > 0 ? (
                <p className="mt-1 text-emerald-100/80">Never expires · Zero monthly renewals</p>
              ) : (
                accessUntilLabel && (
                  <p className="mt-1 text-emerald-100/80">
                    {paidRoles.length > 0 || trialRoles.length > 0
                      ? `Valid through ${accessUntilLabel}`
                      : `Ended ${accessUntilLabel}`}
                  </p>
                )
              )}
            </div>
          </div>
        </section>

        <BillingClient
          accountReference={accountReference}
          paybillConfig={paybillConfig}
          bankConfig={bankConfig}
          initialClaims={initialClaims}
          roleAccess={roleAccess}
          initialSelectedRoles={fallbackSelectedRoles}
          initialCycle={initialCycle}
        />

        <p className="text-center text-xs text-zinc-500">
          Need help reconciling a payment or KRA eTIMS invoice? Review our{' '}
          <Link href="/terms" className="font-semibold text-[#004700] underline underline-offset-4">
            Terms of Service
          </Link>{' '}
          and{' '}
          <Link href="/privacy" className="font-semibold text-[#004700] underline underline-offset-4">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
