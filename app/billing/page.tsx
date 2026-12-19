import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import BrandLogo from '@/components/brand/BrandLogo';
import BillingClient, {
  type PaymentClaimRecord,
  type RoleAccessSummary,
} from '@/components/billing/BillingClient';
import { ANDROID_APP_COOKIE, isAndroidAppRequest } from '@/lib/appMode';
import {
  ALL_DASHBOARD_ROLES,
  BASE_DASHBOARD_PRICE_KSH,
  EXTRA_DASHBOARD_PRICE_KSH,
  ALL_THREE_DASHBOARDS_PRICE_KSH,
  buildPaybillAccountReference,
  computeMembershipWindow,
  formatDashboardRoleLabel,
  getPaybillPublicConfig,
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
    'Choose your OleraiRanchly workspace plan (KSh 100 base + KSh 50 per additional dashboard, KSh 200 for all 3) and view receipts on the web.',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function WebBillingPage({
  searchParams,
}: {
  searchParams: Promise<{ source?: string | string[]; add?: string | string[] }>;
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

  // Strict Consumption-Only guard: never render digital subscription checkout inside Android App Mode
  if (isAndroidApp) {
    return (
      <main className="flex min-h-dvh flex-col bg-[#F1F2EB] text-zinc-950">
        <header className="border-b border-zinc-200 bg-[#FCFBF7]">
          <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
            <Link href="/portal" aria-label="OleraiRanchly portal" className="flex items-center">
              <BrandLogo theme="light" size={40} priority showTagline />
            </Link>
            <Link
              href="/portal"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-sm border border-zinc-300 bg-white px-3 text-xs font-semibold text-zinc-800"
            >
              <ArrowLeft aria-hidden="true" className="size-3.5" /> Back to portal
            </Link>
          </div>
        </header>
        <div className="mx-auto flex w-full max-w-xl flex-1 items-center justify-center px-4 py-12">
          <section className="rounded-md border border-zinc-200 bg-[#FCFBF7] p-6 shadow-sm">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#004700]">
              ACCOUNT ACCESS
            </p>
            <h1 className="mt-2 text-2xl font-bold text-zinc-950">
              Memberships are not purchased inside this Android app
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600">
              OleraiRanchly for Android is a login-only companion app for existing accounts. Digital
              memberships and billing are not available inside this Android app.
            </p>
            <Link
              href="/portal"
              className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-sm bg-[#063D2D] px-5 text-sm font-bold text-white"
            >
              Return to Member Portal
            </Link>
          </section>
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
    userId
      ? supabase
          .from('subscription_payment_claims')
          .select(
            'id, account_reference, paybill_number, selected_roles, mpesa_receipt, payer_phone, amount_ksh, period_days, status, kra_etims_invoice_no, submitted_at, verified_at',
          )
          .eq('owner_id', userId)
          .order('submitted_at', { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [] as PaymentClaimRecord[], error: null }),
  ]);

  const farmerRes = farmerSettled.status === 'fulfilled' ? farmerSettled.value : { data: null, error: farmerSettled.reason };
  const vetRes = vetSettled.status === 'fulfilled' ? vetSettled.value : { data: null, error: vetSettled.reason };
  const agroRes = agroSettled.status === 'fulfilled' ? agroSettled.value : { data: null, error: agroSettled.reason };
  const claimsRes = claimsSettled.status === 'fulfilled' ? claimsSettled.value : { data: [] as PaymentClaimRecord[], error: claimsSettled.reason };

  const mapAccess = (role: DashboardRole, res: { data: unknown; error: unknown }): RoleAccessSummary => {
    const parsed =
      !res.error && res.data && typeof res.data === 'object' ? (res.data as DashboardAccess) : null;
    return {
      role,
      allowed: Boolean(parsed?.allowed),
      reason: parsed?.reason ?? 'payment_required',
      accessUntil: parsed?.accessUntil,
    };
  };

  const roleAccess: RoleAccessSummary[] = [
    mapAccess('farmer', farmerRes),
    mapAccess('veterinarian', vetRes),
    mapAccess('agro-chemist', agroRes),
  ];

  const freeRoles = roleAccess.filter((r) => r.allowed && r.reason === 'free').map((r) => r.role);
  const paidRoles = roleAccess.filter((r) => r.allowed && r.reason === 'paid').map((r) => r.role);
  const trialRoles = roleAccess
    .filter((r) => r.allowed && r.reason !== 'paid' && r.reason !== 'free')
    .map((r) => r.role);

  const requestedAdd = Array.isArray(params.add) ? params.add[0] : params.add;
  const initialSelectedRoles = normalizeDashboardRoles([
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

  const initialClaims: PaymentClaimRecord[] =
    !claimsRes.error && Array.isArray(claimsRes.data)
      ? (claimsRes.data as PaymentClaimRecord[])
      : [];

  const activePaidSummary =
    paidRoles.length === ALL_DASHBOARD_ROLES.length
      ? 'All 3 Dashboards'
      : paidRoles.map((r) => formatDashboardRoleLabel(r)).join(' + ');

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
                OleraiRanchly · WEB MEMBERSHIP PORTAL
              </p>
              <h1 className="mt-2 text-2xl font-bold sm:text-3xl">
                {freeRoles.length > 0
                  ? 'Pre-Launch Free Access: All 3 Dashboards'
                  : paidRoles.length > 0
                    ? `Active plan: ${activePaidSummary}`
                    : trialRoles.length > 0
                      ? 'Your 7-day free trial is active'
                      : 'Choose your OleraiRanchly workspace plan'}
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-emerald-50/80">
                Signed in as <strong className="text-white">{email}</strong>. Start with 1 dashboard
                at <strong>KSh {BASE_DASHBOARD_PRICE_KSH}/month</strong>, add any extra dashboard
                for <strong>+KSh {EXTRA_DASHBOARD_PRICE_KSH}/month</strong>, or unlock all 3 for{' '}
                <strong>KSh {ALL_THREE_DASHBOARDS_PRICE_KSH}/month</strong>. Purchased dashboards
                sync automatically when you log into the Android app.
              </p>
            </div>

            <div className="rounded-sm border border-white/20 bg-[#042B20]/80 px-4 py-3 text-xs">
              <div className="flex items-center gap-2 font-bold text-[#F3C96A]">
                {freeRoles.length > 0 ? (
                  <>
                    <CheckCircle2 aria-hidden="true" className="size-4" /> Pre-Launch Free Plan
                  </>
                ) : paidRoles.length > 0 ? (
                  <>
                    <CheckCircle2 aria-hidden="true" className="size-4" /> {paidRoles.length}/3
                    Dashboards Paid
                  </>
                ) : trialRoles.length > 0 ? (
                  <>
                    <Clock aria-hidden="true" className="size-4" /> 7-Day Free Trial
                  </>
                ) : (
                  <>
                    <ShieldCheck aria-hidden="true" className="size-4" /> Subscription Required
                  </>
                )}
              </div>
              {freeRoles.length > 0 ? (
                <p className="mt-1 text-emerald-100/80">Unrestricted access during testing</p>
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
          initialClaims={initialClaims}
          roleAccess={roleAccess}
          initialSelectedRoles={fallbackSelectedRoles}
        />

        <div className="rounded-sm border border-zinc-200 bg-[#FCFBF7] p-4 text-xs leading-relaxed text-zinc-600">
          <p>
            <strong className="text-zinc-900">Transparent tax &amp; billing compliance:</strong>{' '}
            OleraiRanchly collects membership fees strictly for platform access under Kenyan sole
            proprietorship and KRA eTIMS rules. Physical agro-vet supplies, livestock trades, and
            on-farm veterinary consultations settle directly between buyer and provider outside this
            membership portal.
          </p>
        </div>
      </div>
    </main>
  );
}
