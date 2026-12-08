import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import BrandLogo from '@/components/brand/BrandLogo';
import BillingClient, { type PaymentClaimRecord } from '@/components/billing/BillingClient';
import { ANDROID_APP_COOKIE, isAndroidAppRequest } from '@/lib/appMode';
import {
  ALL_ACCESS_PLAN,
  buildPaybillAccountReference,
  getPaybillPublicConfig,
} from '@/lib/billing';
import type { DashboardAccess } from '@/lib/dashboardAccess';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { getVerifiedClaims } from '@/lib/supabase/session';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Membership & Web Billing | Olerai Ranchly',
  description:
    'Manage your Olerai Ranchly all-access membership and view payment receipts on the web.',
  robots: {
    index: false,
    follow: false,
  },
};

function formatDate(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('en-KE', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export default async function WebBillingPage({
  searchParams,
}: {
  searchParams: Promise<{ source?: string | string[] }>;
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
  });

  // Strict Consumption-Only guard: never render digital subscription checkout inside Android App Mode
  if (isAndroidApp) {
    return (
      <main className="flex min-h-dvh flex-col bg-[#F1F2EB] text-zinc-950">
        <header className="border-b border-zinc-200 bg-[#FCFBF7]">
          <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
            <Link href="/portal" aria-label="Olerai Ranchly portal" className="flex items-center">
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
              Olerai Ranchly for Android is a companion app for your account. Manage or renew your
              membership on the Olerai Ranchly website in your browser, and your active account will
              unlock all three workspaces automatically whenever you sign in here.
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

  const { claims, error } = await getVerifiedClaims(supabase);
  if (error || !claims) redirect('/login?authError=unauthorized&next=%2Fbilling');

  const userId = typeof claims.sub === 'string' ? claims.sub : '';
  const email = typeof claims.email === 'string' ? claims.email : '';
  const accountReference = buildPaybillAccountReference(userId);
  const paybillConfig = getPaybillPublicConfig();

  const [accessRes, claimsRes] = await Promise.all([
    supabase.rpc('get_dashboard_access', { p_role: 'farmer' }),
    userId
      ? supabase
          .from('subscription_payment_claims')
          .select(
            'id, account_reference, paybill_number, mpesa_receipt, payer_phone, amount_ksh, period_days, status, kra_etims_invoice_no, submitted_at, verified_at',
          )
          .eq('owner_id', userId)
          .order('submitted_at', { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [] as PaymentClaimRecord[], error: null }),
  ]);

  const access =
    !accessRes.error && accessRes.data && typeof accessRes.data === 'object'
      ? (accessRes.data as DashboardAccess)
      : null;

  const initialClaims: PaymentClaimRecord[] =
    !claimsRes.error && Array.isArray(claimsRes.data)
      ? (claimsRes.data as PaymentClaimRecord[])
      : [];

  const isPaid = access?.allowed && access.reason === 'paid';
  const isTrial = access?.allowed && (access.reason === 'grace' || access.reason === 'free');
  const accessUntilLabel = formatDate(access?.accessUntil);

  return (
    <main className="flex min-h-dvh flex-col bg-[#F1F2EB] text-zinc-950">
      <header className="border-b border-zinc-200 bg-[#FCFBF7]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/portal" aria-label="Olerai Ranchly portal" className="flex items-center">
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
                OLERAI RANCHLY · WEB MEMBERSHIP PORTAL
              </p>
              <h1 className="mt-2 text-2xl font-bold sm:text-3xl">
                {isPaid
                  ? 'Your All-Access Membership is active'
                  : isTrial
                    ? 'Your 7-day free trial is active'
                    : 'Activate your All-Access Membership'}
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-emerald-50/80">
                Signed in as <strong className="text-white">{email}</strong>. One flat{' '}
                <strong>KSh {ALL_ACCESS_PLAN.priceKshMonthly}/month</strong> membership unlocks
                Farmer, Veterinarian, and Agro-Vet workspaces with zero additional charges.
              </p>
            </div>

            <div className="rounded-sm border border-white/20 bg-[#042B20]/80 px-4 py-3 text-xs">
              <div className="flex items-center gap-2 font-bold text-[#F3C96A]">
                {isPaid ? (
                  <>
                    <CheckCircle2 aria-hidden="true" className="size-4" /> Paid · Active
                  </>
                ) : isTrial ? (
                  <>
                    <Clock aria-hidden="true" className="size-4" /> 7-Day Free Trial
                  </>
                ) : (
                  <>
                    <ShieldCheck aria-hidden="true" className="size-4" /> Renewal Needed
                  </>
                )}
              </div>
              {accessUntilLabel && (
                <p className="mt-1 text-emerald-100/80">
                  {access?.allowed ? `Valid through ${accessUntilLabel}` : `Ended ${accessUntilLabel}`}
                </p>
              )}
            </div>
          </div>
        </section>

        <BillingClient
          accountReference={accountReference}
          paybillConfig={paybillConfig}
          initialClaims={initialClaims}
          planPriceKsh={ALL_ACCESS_PLAN.priceKshMonthly}
        />

        <div className="rounded-sm border border-zinc-200 bg-[#FCFBF7] p-4 text-xs leading-relaxed text-zinc-600">
          <p>
            <strong className="text-zinc-900">Transparent tax &amp; billing compliance:</strong>{' '}
            Olerai Ranchly collects membership fees strictly for platform access under Kenyan sole
            proprietorship and KRA eTIMS rules. Physical agro-vet supplies, livestock trades, and
            on-farm veterinary consultations settle directly between buyer and provider outside this
            membership portal.
          </p>
        </div>
      </div>
    </main>
  );
}
