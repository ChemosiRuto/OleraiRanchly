import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { ArrowRight, ArrowRightLeft, Beef, Check, ShieldCheck, ShoppingCart, Stethoscope } from 'lucide-react';
import BrandLogo from '@/components/brand/BrandLogo';
import MotionRanchBackdrop from '@/components/visuals/MotionRanchBackdrop';
import { ANDROID_APP_COOKIE, isAndroidAppRequest } from '@/lib/appMode';
import { computeMembershipWindow } from '@/lib/billing';
import type { DashboardAccess } from '@/lib/dashboardAccess';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { getVerifiedClaims } from '@/lib/supabase/session';

export const metadata = {
  title: 'Choose your workspace | Olerai Ranchly',
  description: 'Open your Olerai Ranchly workspace across Farmer, Veterinarian, and Agro-Vet tools.',
};

export const dynamic = 'force-dynamic';

const workspaces = [
  {
    number: '01',
    role: 'FARMER',
    title: 'Farmer dashboard',
    description: 'Keep your herd records, services and selling tools in one place.',
    href: '/dashboard/farmer',
    icon: Beef,
    accent: 'text-[#004700]',
    iconSurface: 'bg-[#EAF1E6]',
    edge: 'border-t-[#004700]',
  },
  {
    number: '02',
    role: 'VETERINARIAN',
    title: 'Veterinarian dashboard',
    description: 'Manage your practice, consultations and farmer bookings.',
    href: '/dashboard/veterinarian',
    icon: Stethoscope,
    accent: 'text-[#A9462D]',
    iconSurface: 'bg-[#F8EAE4]',
    edge: 'border-t-[#A9462D]',
  },
  {
    number: '03',
    role: 'AGRO-VET',
    title: 'Agro-Vet dashboard',
    description: 'Showcase products, manage inquiries and reach nearby farmers.',
    href: '/dashboard/agro-chemist',
    icon: ShoppingCart,
    accent: 'text-[#9A6600]',
    iconSurface: 'bg-[#FFF1D0]',
    edge: 'border-t-[#E49B0F]',
  },
];

const includedInPlan = [
  {
    name: 'Farmer Dashboard',
    badge: 'INCLUDED',
    description: 'Full herd register, daily milk yields, medicine records, vet directory, finance links, and community Q&A.',
    features: [
      'Individual animal tags, photos & treatment history',
      'Daily AM/PM milk tracking & weekly reports',
      'Live agro-vet storefront & community marketplace',
    ],
    style: 'border-[#E49B0F] bg-[#FFF9EA]',
    labelStyle: 'text-[#004700] bg-[#EAF1E6]',
  },
  {
    name: 'Veterinarian Dashboard',
    badge: 'INCLUDED',
    description: 'Complete clinical patient records, drug withdrawal tracking, county directory slots, and practice reports.',
    features: [
      'Patient status lifecycle & consultation logs',
      'Live clinic & on-farm booking slot publishing',
      'Biosecurity surveillance & printable reports',
    ],
    style: 'border-zinc-200 bg-white',
    labelStyle: 'text-[#A9462D] bg-[#F8EAE4]',
  },
  {
    name: 'Agro-Vet Dashboard',
    badge: 'INCLUDED',
    description: 'Counter walk-in POS, batch inventory & expiry tracking, online farmer order queue, and supplier ledger.',
    features: [
      'Live storefront synced to Farmer Marketplace',
      'Walk-in POS sales, customer credit & receipts',
      'Supplier invoices, batch expiry & shop analytics',
    ],
    style: 'border-zinc-200 bg-white',
    labelStyle: 'text-[#805500] bg-[#FFF1D0]',
  },
];

export default async function PortalPage({
  searchParams,
}: {
  searchParams: Promise<{
    accessRequired?: string | string[];
    accessError?: string | string[];
    source?: string | string[];
  }>;
}) {
  if (!getSupabasePublicConfig()) redirect('/login?authError=configuration');

  const supabase = await createClient();
  if (!supabase) redirect('/login?authError=configuration');

  const { claims, error } = await getVerifiedClaims(supabase);
  if (error || !claims) redirect('/login?authError=unauthorized');

  const [params, cookieStore, headerStore, accessRes] = await Promise.all([
    searchParams,
    cookies(),
    headers(),
    supabase.rpc('get_dashboard_access', { p_role: 'farmer' }),
  ]);

  const access =
    !accessRes.error && accessRes.data && typeof accessRes.data === 'object'
      ? (accessRes.data as DashboardAccess)
      : null;

  const { daysRemaining, formattedDate: accessUntilFormatted } = computeMembershipWindow(
    access?.accessUntil,
  );

  const isAndroidApp = isAndroidAppRequest({
    cookieValue: cookieStore.get(ANDROID_APP_COOKIE)?.value,
    sourceParam: params.source,
    requestedWith: headerStore.get('x-requested-with'),
    referer: headerStore.get('referer'),
  });

  const accessRequired = Array.isArray(params.accessRequired) ? params.accessRequired[0] : params.accessRequired;
  const accessError = Array.isArray(params.accessError) ? params.accessError[0] : params.accessError;
  const accessRoleLabel =
    accessRequired === 'agro-chemist'
      ? 'Agro-Vet'
      : accessRequired === 'veterinarian'
        ? 'Veterinarian'
        : accessRequired === 'farmer'
          ? 'Farmer'
          : null;

  return (
    <main className="min-h-screen overflow-hidden bg-[#F1F2EB] text-zinc-950">
      <header className="relative z-10 border-b border-zinc-200/80 bg-[#FCFBF7]">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <Link href={isAndroidApp ? '/portal' : '/'} aria-label="Olerai Ranchly home" className="flex items-center">
            <BrandLogo theme="light" size={44} priority showTagline />
          </Link>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-zinc-500 sm:gap-5">
            <span className="hidden items-center gap-2 sm:inline-flex"><ShieldCheck aria-hidden="true" className="size-4 text-[#004700]" /> Member portal</span>
            {!isAndroidApp && (
              <Link href="/" className="rounded-sm border border-zinc-300 px-3 py-2 text-zinc-800 transition-colors hover:border-[#004700] hover:text-[#004700]">Back to site</Link>
            )}
          </div>
        </div>
      </header>

      {access && (
        <div
          className={`border-b px-4 py-2.5 text-xs ${
            access.allowed
              ? 'border-[#004700]/15 bg-[#EAF1E6] text-zinc-800'
              : 'border-[#E49B0F]/40 bg-[#FFF9EA] text-zinc-900'
          }`}
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 sm:px-2 lg:px-4">
            <p className="leading-relaxed">
              {access.reason === 'paid' ? (
                <>
                  <strong className="text-[#004700]">All-Access Membership Active</strong>
                  {accessUntilFormatted ? ` · Valid through ${accessUntilFormatted}` : ''}
                </>
              ) : access.allowed ? (
                <>
                  <strong className="text-[#004700]">7-Day Free Trial Active</strong>
                  {daysRemaining !== null
                    ? ` · ${daysRemaining} day${daysRemaining === 1 ? '' : 's'} remaining`
                    : ''}
                  {accessUntilFormatted ? ` (ends ${accessUntilFormatted})` : ''}
                </>
              ) : isAndroidApp ? (
                <>
                  <strong>Your 7-day free trial has ended.</strong> Manage your Olerai Ranchly
                  membership on our website in your browser to restore workspace access here.
                </>
              ) : (
                <>
                  <strong>Your 7-day free trial has ended.</strong> Activate your KSh 100/month
                  all-access membership on the web billing page to continue.
                </>
              )}
            </p>
            {!isAndroidApp && (
              <Link
                href="/billing"
                className="inline-flex shrink-0 items-center gap-1 font-bold text-[#004700] underline decoration-[#004700]/35 underline-offset-4 hover:decoration-[#004700]"
              >
                Manage membership <ArrowRight aria-hidden="true" className="size-3.5" />
              </Link>
            )}
          </div>
        </div>
      )}

      {accessError && !accessRoleLabel && (
        <div className="border-b border-[#E49B0F]/40 bg-[#FFF9EA] px-4 py-3 text-center text-sm text-zinc-800">
          <strong>Workspace verification is temporarily unavailable.</strong>{' '}
          Please refresh and try opening your dashboard again, or sign out and sign back in.
        </div>
      )}

      {accessRoleLabel && (
        <div className="border-b border-[#E49B0F]/40 bg-[#FFF9EA] px-4 py-3 text-center text-sm text-zinc-800">
          {isAndroidApp ? (
            <>
              <strong>Your 7-day free trial has ended for the {accessRoleLabel} workspace.</strong>{' '}
              Memberships are not purchased inside this Android app. You can activate or manage your
              Olerai Ranchly account membership on our website in your browser, and any active
              account unlocks all three workspaces automatically when you sign in here.
            </>
          ) : (
            <>
              <strong>{accessRoleLabel} dashboard access requires an active all-access membership.</strong>{' '}
              One flat KSh 100/month plan unlocks all three dashboards with no additional charges.
            </>
          )}
        </div>
      )}

      <section className="relative isolate overflow-hidden bg-[#063D2D] text-white">
        <MotionRanchBackdrop showPhoto showGrid intensity="rich" />
        <div className="relative z-10 mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:px-8 lg:py-20">
          <div>
            <p className="mb-5 flex items-center gap-3 text-[11px] font-bold tracking-[0.2em] text-[#F3C96A]">
              <span className="h-px w-8 bg-[#E49B0F]" /> RANCHLY / MEMBER ACCESS
            </p>
            <h1 className="max-w-2xl text-4xl font-bold leading-[1.08] sm:text-5xl lg:text-6xl">
              Your work. Your people. <span className="font-serif font-medium italic text-[#F3C96A]">One place.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-emerald-50/80 sm:text-lg">
              Choose the workspace built around your role and get straight to what matters.
            </p>
            <Link href="#workspaces" className="mt-8 inline-flex min-h-12 items-center gap-5 bg-[#E49B0F] px-5 text-sm font-bold text-zinc-950 transition-colors hover:bg-[#F3C96A]">
              Choose your workspace <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>

          <div className="border-l border-white/20 pl-5 sm:pl-8">
            <div className="mb-2 flex items-center justify-between border-b border-white/20 pb-4">
              <p className="text-[10px] font-bold tracking-[0.2em] text-emerald-50/60">THREE WORKSPACES · ONE ACCOUNT</p>
              <ShieldCheck aria-hidden="true" className="size-4 text-[#F3C96A]" />
            </div>
            <div>
              {workspaces.map((workspace) => (
                <div key={workspace.number} className="flex items-center gap-4 border-b border-white/15 py-4 last:border-b-0">
                  <span className="font-mono text-xs text-white/40">{workspace.number}</span>
                  <span className={`flex size-10 shrink-0 items-center justify-center rounded-sm ${workspace.iconSurface}`}>
                    <workspace.icon aria-hidden="true" className={`size-5 ${workspace.accent}`} strokeWidth={1.8} />
                  </span>
                  <span className="text-sm font-semibold tracking-wide text-white">{workspace.role}</span>
                  <ArrowRight aria-hidden="true" className="ml-auto size-4 text-[#F3C96A]" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <section id="workspaces" className="py-12 sm:py-16 lg:py-20" aria-labelledby="workspace-heading">
          <div className="mb-7 flex flex-col justify-between gap-4 sm:mb-9 sm:flex-row sm:items-end">
            <div>
              <p className="mb-3 text-[11px] font-bold tracking-[0.18em] text-[#004700]">PICK UP WHERE YOU LEFT OFF</p>
              <h2 id="workspace-heading" className="text-3xl font-bold leading-tight sm:text-4xl">Choose your workspace</h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-zinc-600">One connected livestock community. Three focused workspaces.</p>
          </div>

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {workspaces.map((workspace) => (
              <Link key={workspace.number} href={workspace.href} className={`group relative flex min-h-72 flex-col overflow-hidden border border-zinc-200 border-t-[3px] bg-[#FCFBF7] p-5 transition-all duration-200 hover:-translate-y-1 hover:border-zinc-400 hover:shadow-[0_14px_30px_rgba(24,24,27,0.08)] sm:p-6 ${workspace.edge}`}>
                <div className="relative mb-9 flex items-center justify-between">
                  <span className={`flex size-11 items-center justify-center rounded-sm ${workspace.iconSurface}`}>
                    <workspace.icon aria-hidden="true" className={`size-5 ${workspace.accent}`} strokeWidth={1.8} />
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="font-mono text-xs font-semibold text-zinc-400">{workspace.number}</span>
                    <span className={`text-[10px] font-bold tracking-[0.15em] ${workspace.accent}`}>{workspace.role}</span>
                  </span>
                </div>
                <h3 className="text-2xl font-bold">{workspace.title}</h3>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-zinc-600">{workspace.description}</p>
                <span className="mt-auto flex min-h-11 items-center justify-between gap-2 rounded-md bg-[#E49B0F] px-3 py-2 text-xs font-bold tracking-[0.06em] text-zinc-950 transition-colors group-hover:bg-[#F3C96A] sm:px-4">
                  OPEN DASHBOARD <ArrowRight aria-hidden="true" className="size-4 shrink-0 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      </div>

      {isAndroidApp ? (
        /* Consumption-only Android app section: plain non-clickable text only (0% Play fees, zero external payment links) */
        <section id="membership" className="border-y border-zinc-200 bg-[#FCFBF7]" aria-labelledby="membership-heading">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
            <div className="rounded-sm border border-zinc-200 bg-white p-5 sm:p-6">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#004700]">
                ACCOUNT &amp; WORKSPACE ACCESS
              </p>
              <h2 id="membership-heading" className="mt-2 text-2xl font-bold text-zinc-950">
                All three workspaces in one Olerai Ranchly account
              </h2>
              <p className="mt-2.5 max-w-3xl text-sm leading-relaxed text-zinc-600">
                New accounts start with a 7-day free trial across Farmer, Veterinarian, and Agro-Vet
                dashboards. Digital memberships are not purchased inside this Android app. You can
                manage or renew your Olerai Ranchly membership on our website in your browser, and
                any active account works automatically whenever you sign in here.
              </p>
              <p className="mt-3 text-xs leading-relaxed text-zinc-500">
                Physical agro-vet supplies, livestock trades, and in-person veterinary visits settle
                directly between farmer and service provider outside the app.
              </p>
            </div>
          </div>
        </section>
      ) : (
        <section id="pricing" className="border-y border-zinc-200 bg-[#FCFBF7]" aria-labelledby="pricing-heading">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
            <div className="mb-8 flex flex-col justify-between gap-4 sm:mb-10 sm:flex-row sm:items-end">
              <div>
                <p className="mb-3 text-[11px] font-bold tracking-[0.18em] text-[#9A6600]">ONE FLAT ALL-ACCESS PLAN</p>
                <h2 id="pricing-heading" className="text-3xl font-bold leading-tight sm:text-4xl">
                  KSh 100 / month for all three dashboards.
                </h2>
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-600">
                  Every feature across Farmer, Veterinarian, and Agro-Vet is included under one
                  monthly rate with zero additional charges or per-role add-ons.
                </p>
              </div>
              <span className="border-l-2 border-[#E49B0F] pl-3 text-xs font-medium text-zinc-500">
                Flat monthly price in Kenyan shillings
              </span>
            </div>

            <div className="mb-6 flex items-start gap-3 border-l-2 border-[#E49B0F] bg-[#F1F2EB] p-4 sm:items-center">
              <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#004700] sm:mt-0" />
              <p className="text-sm leading-relaxed text-zinc-700">
                <span className="font-bold text-zinc-950">Starting free 7 days trial:</span>{' '}
                New accounts receive 7 full days of access across all three dashboards with no
                payment card required. After day 7, continue on the flat KSh 100/month all-access
                plan with no additional charges.
              </p>
            </div>

            <div className="grid gap-3 lg:grid-cols-3">
              {includedInPlan.map((item) => (
                <article key={item.name} className={`group relative flex h-full flex-col overflow-hidden border p-5 transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_14px_30px_rgba(24,24,27,0.08)] sm:p-6 ${item.style}`}>
                  <div className="mb-4">
                    <span className={`inline-flex px-2 py-1 text-[9px] font-bold tracking-[0.12em] ${item.labelStyle}`}>{item.badge}</span>
                    <h3 className="mt-3 text-xl font-bold">{item.name}</h3>
                  </div>
                  <p className="min-h-10 text-sm leading-relaxed text-zinc-600">{item.description}</p>
                  <ul className="mt-5 space-y-3 text-sm text-zinc-700">
                    {item.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5">
                        <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#004700]" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>

            <div className="mt-8 grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
              <div className="bg-[#063D2D] p-5 text-white sm:p-6">
                <p className="mb-2 text-[10px] font-bold tracking-[0.18em] text-[#F3C96A]">ALL-ACCESS MEMBERSHIP</p>
                <div className="flex flex-wrap items-baseline gap-2">
                  <p className="font-mono text-4xl font-bold text-white">KSh 100</p>
                  <p className="text-sm font-medium text-emerald-50/75">/ month · all 3 dashboards</p>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-emerald-50/80">
                  Switch freely between Farmer, Veterinarian, and Agro-Vet from one account. Every
                  module and update is included without any extra role charges.
                </p>
                <Link
                  href="/billing"
                  className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-sm bg-[#E49B0F] px-4 text-xs font-bold uppercase tracking-[0.06em] text-zinc-950 transition-colors hover:bg-[#F3C96A]"
                >
                  Open web billing &amp; status <ArrowRight aria-hidden="true" className="size-3.5" />
                </Link>
              </div>
              <div className="flex flex-col justify-between border border-zinc-200 bg-white p-5 text-xs leading-relaxed text-zinc-600 sm:p-6">
                <div>
                  <p className="font-bold text-zinc-900">Membership &amp; billing terms</p>
                  <ul className="mt-2.5 list-disc space-y-1.5 pl-4">
                    <li>
                      <strong>7-day free trial:</strong> Full access to all three dashboards with no
                      automatic billing when day 7 ends.
                    </li>
                    <li>
                      <strong>Separate web billing:</strong> Memberships are managed exclusively on
                      our separate web billing page outside the Android app.
                    </li>
                    <li>
                      <strong>Physical goods &amp; on-farm services:</strong> Agro-vet supplies,
                      livestock sales, and in-person veterinary visits settle directly between buyer
                      and provider outside the app.
                    </li>
                  </ul>
                </div>
                <p className="mt-3 text-[11px] text-zinc-500">
                  See our <Link href="/terms" className="font-semibold text-[#004700] underline underline-offset-4">Terms of Service</Link> and <Link href="/privacy" className="font-semibold text-[#004700] underline underline-offset-4">Privacy Policy</Link> for full details.
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-start gap-3 border-l-2 border-[#E49B0F] bg-[#F1F2EB] p-4 sm:items-center">
              <ArrowRightLeft aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#004700] sm:mt-0" />
              <p className="text-xs leading-relaxed text-zinc-600">
                Switch seamlessly between Farmer, Veterinarian, and Agro-Vet anytime from your
                dashboard sidebar with zero extra fees.
              </p>
            </div>
          </div>
        </section>
      )}

      <section className="bg-[#E49B0F] text-zinc-950" aria-labelledby="ready-heading">
        <div className="mx-auto grid max-w-7xl gap-7 px-4 py-10 sm:px-6 sm:py-12 lg:grid-cols-[1fr_auto] lg:items-center lg:px-8">
          <div>
            <p className="mb-2 text-[10px] font-bold tracking-[0.18em] text-zinc-800">YOUR NEXT MOVE</p>
            <h2 id="ready-heading" className="text-3xl font-bold leading-tight sm:text-4xl">Ready to start?</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-800">Choose your workspace today and switch seamlessly anytime from your dashboard.</p>
          </div>
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            <Link href="#workspaces" className="inline-flex min-h-12 items-center justify-between gap-6 rounded-md bg-[#063D2D] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#004700]">
              Choose a workspace <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
            {!isAndroidApp && (
              <Link href="#pricing" className="inline-flex min-h-11 items-center px-2 text-sm font-bold text-zinc-900 underline decoration-zinc-800/40 underline-offset-4 transition-colors hover:decoration-zinc-950">
                Review pricing
              </Link>
            )}
          </div>
        </div>
      </section>

      <footer className="bg-[#063D2D] text-emerald-50">
        <div className="mx-auto grid w-full min-w-0 gap-9 px-4 py-10 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center lg:px-8">
          <Link href={isAndroidApp ? '/portal' : '/'} aria-label="Olerai Ranchly home" className="flex items-center justify-self-start">
            <BrandLogo theme="dark" size={48} subtitle="MEMBER WORKSPACE" />
          </Link>
          <nav aria-label="Portal footer" className="flex max-w-full flex-wrap items-center gap-x-6 gap-y-3 text-sm font-medium text-emerald-50/80 md:justify-end">
            <Link href="#workspaces" className="transition-colors hover:text-[#F3C96A]">Workspaces</Link>
            {!isAndroidApp && (
              <Link href="#pricing" className="transition-colors hover:text-[#F3C96A]">Pricing</Link>
            )}
            <Link href="/privacy" className="transition-colors hover:text-[#F3C96A]">Privacy</Link>
            <Link href="/terms" className="transition-colors hover:text-[#F3C96A]">Terms</Link>
            <Link href="/account-deletion" className="transition-colors hover:text-[#F3C96A]">Delete account</Link>
            {!isAndroidApp && (
              <Link href="/" className="transition-colors hover:text-[#F3C96A]">Main site</Link>
            )}
          </nav>
        </div>
        <div className="border-t border-white/15">
          <div className="mx-auto flex w-full min-w-0 flex-col gap-2 px-4 py-4 text-xs text-emerald-100/60 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
            <span>© 2026 Olerai Ranchly</span>
            <span>Built for the people behind every herd.</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
