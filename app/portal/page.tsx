import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  ArrowRight,
  ArrowRightLeft,
  Beef,
  Check,
  CheckCircle2,
  Lock,
  ShieldCheck,
  ShoppingCart,
  Stethoscope,
} from 'lucide-react';
import PortalSignOutButton from '@/components/auth/PortalSignOutButton';
import BrandLogo from '@/components/brand/BrandLogo';
import MotionRanchBackdrop from '@/components/visuals/MotionRanchBackdrop';
import {
  ANDROID_APP_COOKIE,
  LAST_ROLE_COOKIE,
  isAndroidAppRequest,
  resolvePreferredDashboardPath,
} from '@/lib/appMode';
import {
  ALL_THREE_DASHBOARDS_PRICE_KSH,
  ANNUAL_ALL_THREE_PRICE_KSH,
  ANNUAL_BASE_PRICE_KSH,
  BASE_DASHBOARD_PRICE_KSH,
  EXTRA_DASHBOARD_PRICE_KSH,
  LIFETIME_ALL_THREE_PRICE_KSH,
  LIFETIME_BASE_PRICE_KSH,
  LIFETIME_TWO_DASHBOARDS_PRICE_KSH,
  TWO_DASHBOARDS_PRICE_KSH,
  computeMembershipWindow,
  formatDashboardRoleLabel,
} from '@/lib/billing';
import {
  getPrelaunchFreeAccess,
  isPrelaunchFreeAccessEmail,
  type DashboardAccess,
  type DashboardRole,
} from '@/lib/dashboardAccess';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { getVerifiedClaims } from '@/lib/supabase/session';

export const metadata = {
  title: 'Choose your workspace | OleraiRanchly',
  description: 'Open your OleraiRanchly workspace across Farmer, Veterinarian, and Agro-Vet tools.',
};

export const dynamic = 'force-dynamic';

const workspaces: ReadonlyArray<{
  roleKey: DashboardRole;
  number: string;
  role: string;
  title: string;
  description: string;
  href: string;
  icon: typeof Beef;
  accent: string;
  iconSurface: string;
  edge: string;
}> = [
  {
    roleKey: 'farmer',
    number: '01',
    role: 'FARMER',
    title: 'Farmer dashboard',
    description: 'Keep your herd records, daily milk yields, vet bookings, and marketplace in one place.',
    href: '/dashboard/farmer',
    icon: Beef,
    accent: 'text-[#004700]',
    iconSurface: 'bg-[#EAF1E6]',
    edge: 'border-t-[#004700]',
  },
  {
    roleKey: 'veterinarian',
    number: '02',
    role: 'VETERINARIAN',
    title: 'Veterinarian dashboard',
    description: 'Manage your practice, clinical patients, withdrawal timelines, and farmer bookings.',
    href: '/dashboard/veterinarian',
    icon: Stethoscope,
    accent: 'text-[#A9462D]',
    iconSurface: 'bg-[#F8EAE4]',
    edge: 'border-t-[#A9462D]',
  },
  {
    roleKey: 'agro-chemist',
    number: '03',
    role: 'AGRO-VET',
    title: 'Agro-Vet dashboard',
    description: 'Publish storefront stock, ring up walk-in POS sales, and fulfill online farmer orders.',
    href: '/dashboard/agro-chemist',
    icon: ShoppingCart,
    accent: 'text-[#9A6600]',
    iconSurface: 'bg-[#FFF1D0]',
    edge: 'border-t-[#E49B0F]',
  },
];

const pricingTiers = [
  {
    name: '1 Workspace (Base Plan)',
    badge: 'START HERE',
    price: `KSh ${BASE_DASHBOARD_PRICE_KSH}`,
    cadence: '/ month',
    description:
      'Choose any single workspace — Farmer, Veterinarian, or Agro-Vet — with every feature inside that role included.',
    features: [
      'Full access to your chosen dashboard & cloud sync',
      'Works automatically on Web & the Android app',
      'Upgrade or add another workspace anytime',
    ],
    style: 'border-zinc-200 bg-white',
    labelStyle: 'text-[#004700] bg-[#EAF1E6]',
  },
  {
    name: '2 Workspaces (+1 Add-On)',
    badge: '+KSH 50 ADD-ON',
    price: `KSh ${TWO_DASHBOARDS_PRICE_KSH}`,
    cadence: '/ month',
    description:
      'Ideal when you operate two roles — for example Farmer + Agro-Vet shop, or Farmer + Veterinary practice.',
    features: [
      `KSh ${BASE_DASHBOARD_PRICE_KSH} base + KSh ${EXTRA_DASHBOARD_PRICE_KSH} additional workspace`,
      'Instant sidebar role switching under one login',
      'Synced livestock, booking, and storefront records',
    ],
    style: 'border-zinc-200 bg-white',
    labelStyle: 'text-[#A9462D] bg-[#F8EAE4]',
  },
  {
    name: 'All 3 Workspaces (Full Suite)',
    badge: 'COMPLETE ACCESS',
    price: `KSh ${ALL_THREE_DASHBOARDS_PRICE_KSH}`,
    cadence: '/ month',
    description:
      'Unlock Farmer, Veterinarian, and Agro-Vet together under one OleraiRanchly account for maximum versatility.',
    features: [
      `KSh ${BASE_DASHBOARD_PRICE_KSH} base + KSh ${EXTRA_DASHBOARD_PRICE_KSH} + KSh ${EXTRA_DASHBOARD_PRICE_KSH}`,
      'Every feature across all three dashboards included',
      'Seamless switching across phone and desktop',
    ],
    style: 'border-[#E49B0F] bg-[#FFF9EA]',
    labelStyle: 'text-[#805500] bg-[#FFF1D0]',
  },
];

function parseAccess(res: { data: unknown; error: unknown }): DashboardAccess | null {
  if (res.error || !res.data || typeof res.data !== 'object') return null;
  return res.data as DashboardAccess;
}

export default async function PortalPage({
  searchParams,
}: {
  searchParams: Promise<{
    accessRequired?: string | string[];
    accessError?: string | string[];
    source?: string | string[];
    choose?: string | string[];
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

  if (!getSupabasePublicConfig()) redirect('/login?authError=configuration');

  const supabase = await createClient();
  if (!supabase) redirect('/login?authError=configuration');

  const { claims, error } = await getVerifiedClaims(supabase);
  if (error || !claims) {
    redirect(isAndroidApp ? '/login' : '/login?authError=unauthorized');
  }

  const claimEmail = typeof claims.email === 'string' ? claims.email : null;
  const isPrelaunchFree = isPrelaunchFreeAccessEmail(claimEmail);

  let accessByRole: Record<DashboardRole, DashboardAccess | null>;
  if (isPrelaunchFree) {
    const freeAccess = getPrelaunchFreeAccess();
    accessByRole = {
      farmer: freeAccess,
      veterinarian: freeAccess,
      'agro-chemist': freeAccess,
    };
  } else {
    const [farmerSettled, vetSettled, agroSettled] = await Promise.allSettled([
      supabase.rpc('get_dashboard_access', { p_role: 'farmer' }),
      supabase.rpc('get_dashboard_access', { p_role: 'veterinarian' }),
      supabase.rpc('get_dashboard_access', { p_role: 'agro-chemist' }),
    ]);

    accessByRole = {
      farmer: farmerSettled.status === 'fulfilled' ? parseAccess(farmerSettled.value) : null,
      veterinarian: vetSettled.status === 'fulfilled' ? parseAccess(vetSettled.value) : null,
      'agro-chemist': agroSettled.status === 'fulfilled' ? parseAccess(agroSettled.value) : null,
    };
  }

  const chooseParam = Array.isArray(params.choose) ? params.choose[0] : params.choose;
  const accessRequired = Array.isArray(params.accessRequired)
    ? params.accessRequired[0]
    : params.accessRequired;
  const accessError = Array.isArray(params.accessError)
    ? params.accessError[0]
    : params.accessError;

  // In the native Android app, open straight into the member's active dashboard Overview
  // unless they explicitly asked to view the workspace chooser or hit an access notice.
  if (isAndroidApp && chooseParam !== '1' && !accessRequired && !accessError) {
    const preferredDashboard = resolvePreferredDashboardPath(
      accessByRole,
      cookieStore.get(LAST_ROLE_COOKIE)?.value,
    );
    if (preferredDashboard) {
      redirect(preferredDashboard);
    }
  }

  const roleEntries = (['farmer', 'veterinarian', 'agro-chemist'] as const).map((role) => ({
    role,
    access: accessByRole[role],
  }));

  const unlockedRoles = roleEntries.filter((entry) => entry.access?.allowed);
  const lifetimeRoles = roleEntries.filter(
    (entry) =>
      entry.access?.allowed && (entry.access.reason === 'lifetime' || entry.access.isLifetime),
  );
  const freeRoles = roleEntries.filter(
    (entry) => entry.access?.allowed && entry.access.reason === 'free',
  );
  const paidRoles = roleEntries.filter(
    (entry) => entry.access?.allowed && entry.access.reason === 'paid',
  );
  const trialRoles = roleEntries.filter(
    (entry) =>
      entry.access?.allowed &&
      entry.access.reason !== 'paid' &&
      entry.access.reason !== 'free' &&
      entry.access.reason !== 'lifetime' &&
      !entry.access.isLifetime,
  );

  const primaryAccess =
    freeRoles[0]?.access ??
    lifetimeRoles[0]?.access ??
    paidRoles[0]?.access ??
    trialRoles[0]?.access ??
    accessByRole.farmer ??
    null;

  const { daysRemaining, formattedDate: accessUntilFormatted } = computeMembershipWindow(
    primaryAccess?.accessUntil ?? undefined,
  );

  const accessRoleLabel =
    accessRequired === 'agro-chemist'
      ? 'Agro-Vet'
      : accessRequired === 'veterinarian'
        ? 'Veterinarian'
        : accessRequired === 'farmer'
          ? 'Farmer'
          : null;

  const activeNamesLabel =
    unlockedRoles.length === 3
      ? 'All 3 dashboards'
      : unlockedRoles.map((entry) => formatDashboardRoleLabel(entry.role)).join(' + ');

  return (
    <main className="min-h-screen overflow-hidden bg-[#F1F2EB] text-zinc-950">
      <header className="relative z-10 border-b border-zinc-200/80 bg-[#FCFBF7]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3 sm:px-6 lg:px-8">
          <Link
            href={isAndroidApp ? '/portal' : '/'}
            aria-label="OleraiRanchly home"
            className="flex min-w-0 shrink-0 items-center"
          >
            <BrandLogo theme="light" size={40} priority showTagline />
          </Link>
          <div className="flex shrink-0 items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-zinc-500 sm:gap-3">
            <span className="hidden items-center gap-1.5 sm:inline-flex">
              <ShieldCheck aria-hidden="true" className="size-4 text-[#004700]" /> Member portal
            </span>
            {!isAndroidApp && (
              <Link
                href="/"
                className="hidden rounded-sm border border-zinc-300 px-3 py-2 text-zinc-800 transition-colors hover:border-[#004700] hover:text-[#004700] sm:inline-flex"
              >
                Back to site
              </Link>
            )}
            <PortalSignOutButton />
          </div>
        </div>
      </header>

      {primaryAccess && (
        <div
          className={`border-b px-4 py-2.5 text-xs ${
            unlockedRoles.length > 0
              ? 'border-[#004700]/15 bg-[#EAF1E6] text-zinc-800'
              : 'border-[#E49B0F]/40 bg-[#FFF9EA] text-zinc-900'
          }`}
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 sm:px-2 lg:px-4">
            <p className="leading-relaxed">
              {freeRoles.length > 0 ? (
                <>
                  <strong className="text-[#004700]">
                    Pre-Launch Free Access: {activeNamesLabel}
                  </strong>{' '}
                  · Unrestricted test access
                </>
              ) : lifetimeRoles.length > 0 ? (
                <>
                  <strong className="text-[#004700]">
                    Founding Lifetime License: {activeNamesLabel}
                  </strong>{' '}
                  · Permanent access (never expires)
                </>
              ) : paidRoles.length > 0 ? (
                <>
                  <strong className="text-[#004700]">Active Plan: {activeNamesLabel}</strong>
                  {accessUntilFormatted ? ` · Valid through ${accessUntilFormatted}` : ''}
                </>
              ) : trialRoles.length > 0 ? (
                <>
                  <strong className="text-[#004700]">7-Day Free Trial Active</strong>
                  {daysRemaining !== null
                    ? ` · ${daysRemaining} day${daysRemaining === 1 ? '' : 's'} remaining`
                    : ''}
                  {accessUntilFormatted ? ` (ends ${accessUntilFormatted})` : ''}
                </>
              ) : isAndroidApp ? (
                <>
                  <strong>No active workspace is currently enabled on this account.</strong> In-app
                  subscriptions are not available in this Android app.
                </>
              ) : (
                <>
                  <strong>Your 7-day free trial has ended.</strong> Activate your workspace plan
                  (from KSh {BASE_DASHBOARD_PRICE_KSH}/month) on the web billing page to continue.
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
              <strong>The {accessRoleLabel} workspace is not enabled on this account.</strong>{' '}
              Memberships are not purchased inside this Android app. Any workspace enabled on your
              OleraiRanchly account unlocks automatically when you sign in.
            </>
          ) : (
            <>
              <strong>{accessRoleLabel} dashboard access is not yet active on your plan.</strong>{' '}
              Start with 1 workspace at KSh {BASE_DASHBOARD_PRICE_KSH}/month, or add any extra
              workspace for +KSh {EXTRA_DASHBOARD_PRICE_KSH}/month (KSh{' '}
              {ALL_THREE_DASHBOARDS_PRICE_KSH}/month for all 3).{' '}
              <Link
                href={`/billing?add=${accessRequired}`}
                className="font-bold text-[#004700] underline underline-offset-4"
              >
                Unlock on web billing
              </Link>
            </>
          )}
        </div>
      )}

      <section className="relative isolate overflow-hidden bg-[#063D2D] text-white">
        <MotionRanchBackdrop showPhoto showGrid intensity="rich" />
        <div className="relative z-10 mx-auto grid max-w-7xl gap-10 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:px-8 lg:py-16">
          <div>
            <p className="mb-4 flex items-center gap-3 text-[11px] font-bold tracking-[0.2em] text-[#F3C96A]">
              <span className="h-px w-8 bg-[#E49B0F]" /> RANCHLY / MEMBER ACCESS
            </p>
            <h1 className="max-w-2xl text-3xl font-bold leading-[1.08] sm:text-5xl lg:text-6xl">
              Your work. Your people.{' '}
              <span className="font-serif font-medium italic text-[#F3C96A]">One place.</span>
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-emerald-50/80 sm:text-lg">
              {unlockedRoles.length > 0
                ? 'Open any workspace unlocked on your OleraiRanchly account below.'
                : isAndroidApp
                  ? 'Sign in with an active OleraiRanchly member account to open your dashboards.'
                  : 'Choose your workspace plan on the web to unlock your dashboards across web and Android.'}
            </p>
            <Link
              href="#workspaces"
              className="mt-7 inline-flex min-h-12 items-center gap-5 bg-[#E49B0F] px-5 text-sm font-bold text-zinc-950 transition-colors hover:bg-[#F3C96A]"
            >
              View your workspaces <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>

          <div className="border-l border-white/20 pl-5 sm:pl-8">
            <div className="mb-2 flex items-center justify-between border-b border-white/20 pb-3.5">
              <p className="text-[10px] font-bold tracking-[0.2em] text-emerald-50/60">
                YOUR ACCOUNT ACCESS
              </p>
              <ShieldCheck aria-hidden="true" className="size-4 text-[#F3C96A]" />
            </div>
            <div>
              {workspaces.map((workspace) => {
                const roleAccess = accessByRole[workspace.roleKey];
                const isUnlocked = Boolean(roleAccess?.allowed);
                return (
                  <div
                    key={workspace.number}
                    className="flex items-center gap-3.5 border-b border-white/15 py-3.5 last:border-b-0"
                  >
                    <span className="font-mono text-xs text-white/40">{workspace.number}</span>
                    <span
                      className={`flex size-9 shrink-0 items-center justify-center rounded-sm ${workspace.iconSurface}`}
                    >
                      <workspace.icon
                        aria-hidden="true"
                        className={`size-4 ${workspace.accent}`}
                        strokeWidth={1.8}
                      />
                    </span>
                    <span className="text-sm font-semibold tracking-wide text-white">
                      {workspace.role}
                    </span>
                    <span
                      className={`ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        isUnlocked
                          ? 'bg-[#34D399]/20 text-[#6EE7B7]'
                          : 'bg-white/10 text-emerald-100/60'
                      }`}
                    >
                      {isUnlocked ? (
                        <>
                          <CheckCircle2 aria-hidden="true" className="size-3" />
                          {roleAccess?.reason === 'free'
                            ? 'Free Access'
                            : roleAccess?.reason === 'lifetime' || roleAccess?.isLifetime
                              ? 'Lifetime'
                              : roleAccess?.reason === 'paid'
                                ? 'Active'
                                : 'Trial'}
                        </>
                      ) : (
                        <>
                          <Lock aria-hidden="true" className="size-3" /> Locked
                        </>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <section
          id="workspaces"
          className="py-10 sm:py-14 lg:py-16"
          aria-labelledby="workspace-heading"
        >
          <div className="mb-7 flex flex-col justify-between gap-4 sm:mb-9 sm:flex-row sm:items-end">
            <div>
              <p className="mb-2 text-[11px] font-bold tracking-[0.18em] text-[#004700]">
                PICK UP WHERE YOU LEFT OFF
              </p>
              <h2 id="workspace-heading" className="text-3xl font-bold leading-tight sm:text-4xl">
                Choose your workspace
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-zinc-600">
              {unlockedRoles.length === 3
                ? 'All three connected workspaces are unlocked on your account.'
                : unlockedRoles.length > 0
                  ? `${unlockedRoles.length} of 3 workspaces currently active on your account.`
                  : isAndroidApp
                    ? 'No workspaces are currently enabled on this account.'
                    : 'Activate a workspace plan on the OleraiRanchly website to begin.'}
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {workspaces.map((workspace) => {
              const roleAccess = accessByRole[workspace.roleKey];
              const isUnlocked = Boolean(roleAccess?.allowed);
              const isFreeRole = Boolean(roleAccess?.allowed && roleAccess.reason === 'free');
              const isLifetimeRole = Boolean(
                roleAccess?.allowed && (roleAccess.reason === 'lifetime' || roleAccess.isLifetime),
              );
              const isPaidRole = Boolean(roleAccess?.allowed && roleAccess.reason === 'paid');

              if (isUnlocked) {
                return (
                  <Link
                    key={workspace.number}
                    href={workspace.href}
                    className={`group relative flex min-h-72 flex-col overflow-hidden border border-zinc-200 border-t-[3px] bg-[#FCFBF7] p-5 transition-all duration-200 hover:-translate-y-1 hover:border-zinc-400 hover:shadow-[0_14px_30px_rgba(24,24,27,0.08)] sm:p-6 ${workspace.edge}`}
                  >
                    <div className="relative mb-7 flex items-center justify-between gap-2">
                      <span
                        className={`flex size-11 items-center justify-center rounded-sm ${workspace.iconSurface}`}
                      >
                        <workspace.icon
                          aria-hidden="true"
                          className={`size-5 ${workspace.accent}`}
                          strokeWidth={1.8}
                        />
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF1E6] px-2.5 py-0.5 text-[10px] font-bold text-[#004700]">
                          <CheckCircle2 aria-hidden="true" className="size-3" />
                          {isFreeRole
                            ? 'FREE ACCESS'
                            : isLifetimeRole
                              ? 'LIFETIME'
                              : isPaidRole
                                ? 'ACTIVE'
                                : '7-DAY TRIAL'}
                        </span>
                        <span className={`text-[10px] font-bold tracking-[0.15em] ${workspace.accent}`}>
                          {workspace.role}
                        </span>
                      </div>
                    </div>
                    <h3 className="text-2xl font-bold">{workspace.title}</h3>
                    <p className="mt-2 max-w-sm text-sm leading-relaxed text-zinc-600">
                      {workspace.description}
                    </p>
                    <span className="mt-auto flex min-h-11 items-center justify-between gap-2 rounded-md bg-[#E49B0F] px-3 py-2 text-xs font-bold tracking-[0.06em] text-zinc-950 transition-colors group-hover:bg-[#F3C96A] sm:px-4">
                      OPEN DASHBOARD{' '}
                      <ArrowRight
                        aria-hidden="true"
                        className="size-4 shrink-0 transition-transform group-hover:translate-x-1"
                      />
                    </span>
                  </Link>
                );
              }

              return (
                <article
                  key={workspace.number}
                  className="relative flex min-h-72 flex-col overflow-hidden border border-zinc-200 border-t-[3px] border-t-zinc-300 bg-[#FCFBF7]/80 p-5 sm:p-6"
                >
                  <div className="relative mb-7 flex items-center justify-between gap-2">
                    <span className="flex size-11 items-center justify-center rounded-sm bg-zinc-100 text-zinc-400">
                      <workspace.icon aria-hidden="true" className="size-5" strokeWidth={1.8} />
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-zinc-200/80 px-2.5 py-0.5 text-[10px] font-bold text-zinc-600">
                      <Lock aria-hidden="true" className="size-3" />
                      NOT ON PLAN
                    </span>
                  </div>
                  <h3 className="text-2xl font-bold text-zinc-700">{workspace.title}</h3>
                  <p className="mt-2 max-w-sm text-sm leading-relaxed text-zinc-500">
                    {workspace.description}
                  </p>

                  {isAndroidApp ? (
                    <p className="mt-auto rounded-md border border-zinc-200 bg-[#F1F2EB] px-3.5 py-2.5 text-xs leading-relaxed text-zinc-600">
                      Not enabled on this account. Workspace plans are not purchased inside this
                      Android app.
                    </p>
                  ) : (
                    <Link
                      href={`/billing?add=${workspace.roleKey}`}
                      className="mt-auto flex min-h-11 items-center justify-between gap-2 rounded-md border border-[#063D2D] bg-[#063D2D] px-3 py-2 text-xs font-bold tracking-[0.04em] text-white transition-colors hover:bg-[#004700] sm:px-4"
                    >
                      <span>
                        {paidRoles.length > 0
                          ? `ADD WORKSPACE (+KSh ${EXTRA_DASHBOARD_PRICE_KSH}/MO)`
                          : `ACTIVATE (KSh ${BASE_DASHBOARD_PRICE_KSH}/MO)`}
                      </span>
                      <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
                    </Link>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      </div>

      {isAndroidApp ? (
        /* Strict Consumption-Only Android companion section: neutral non-clickable text only (0% Play fees) */
        <section
          id="membership"
          className="border-y border-zinc-200 bg-[#FCFBF7]"
          aria-labelledby="membership-heading"
        >
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
            <div className="rounded-sm border border-zinc-200 bg-white p-5 sm:p-6">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#004700]">
                ACCOUNT &amp; WORKSPACE ACCESS
              </p>
              <h2 id="membership-heading" className="mt-2 text-2xl font-bold text-zinc-950">
                Your enabled OleraiRanchly workspaces stay synced here
              </h2>
              <p className="mt-2.5 max-w-3xl text-sm leading-relaxed text-zinc-600">
                OleraiRanchly for Android is a login-only companion app for existing accounts.
                Digital subscriptions and account sign-ups are not available inside this Android
                app; any active dashboard on your account unlocks automatically when you sign in.
              </p>
              <p className="mt-3 text-xs leading-relaxed text-zinc-500">
                Physical agro-vet supplies, livestock trades, and in-person veterinary visits settle
                directly between farmer and service provider outside the app.
              </p>
            </div>
          </div>
        </section>
      ) : (
        <section
          id="pricing"
          className="border-y border-zinc-200 bg-[#FCFBF7]"
          aria-labelledby="pricing-heading"
        >
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
            <div className="mb-8 flex flex-col justify-between gap-4 sm:mb-10 sm:flex-row sm:items-end">
              <div>
                <p className="mb-3 text-[11px] font-bold tracking-[0.18em] text-[#9A6600]">
                  FLEXIBLE KENYAN WORKSPACE PRICING
                </p>
                <h2 id="pricing-heading" className="text-3xl font-bold leading-tight sm:text-4xl">
                  KSh {BASE_DASHBOARD_PRICE_KSH} for 1 dashboard · +KSh {EXTRA_DASHBOARD_PRICE_KSH}{' '}
                  per extra role.
                </h2>
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-600">
                  Pay <strong>Monthly</strong> (KSh {BASE_DASHBOARD_PRICE_KSH}–
                  {ALL_THREE_DASHBOARDS_PRICE_KSH}), save 2 months free with an{' '}
                  <strong>Annual Pass</strong> (KSh {ANNUAL_BASE_PRICE_KSH.toLocaleString('en-KE')}–
                  {ANNUAL_ALL_THREE_PRICE_KSH.toLocaleString('en-KE')}/yr), or choose a{' '}
                  <strong>One-Time Lifetime License</strong> (KSh{' '}
                  {LIFETIME_BASE_PRICE_KSH.toLocaleString('en-KE')} · KSh{' '}
                  {LIFETIME_TWO_DASHBOARDS_PRICE_KSH.toLocaleString('en-KE')} · KSh{' '}
                  {LIFETIME_ALL_THREE_PRICE_KSH.toLocaleString('en-KE')} once — own forever).
                </p>
              </div>
              <span className="border-l-2 border-[#E49B0F] pl-3 text-xs font-medium text-zinc-500">
                Monthly · Annual · One-Time Lifetime (KES)
              </span>
            </div>

            <div className="mb-6 flex items-start gap-3 border-l-2 border-[#E49B0F] bg-[#F1F2EB] p-4 sm:items-center">
              <ShieldCheck
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-[#004700] sm:mt-0"
              />
              <p className="text-sm leading-relaxed text-zinc-700">
                <span className="font-bold text-zinc-950">Starting free 7 days trial:</span> New
                accounts enjoy 7 full days across all three dashboards with no card required and no
                automatic charge. After day 7, activate only the workspace(s) you need on our web
                billing page.
              </p>
            </div>

            <div className="grid gap-3 lg:grid-cols-3">
              {pricingTiers.map((item) => (
                <article
                  key={item.name}
                  className={`group relative flex h-full flex-col overflow-hidden border p-5 transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_14px_30px_rgba(24,24,27,0.08)] sm:p-6 ${item.style}`}
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex px-2 py-1 text-[9px] font-bold tracking-[0.12em] ${item.labelStyle}`}
                    >
                      {item.badge}
                    </span>
                    <span className="font-mono text-xl font-black text-zinc-950">
                      {item.price}
                      <span className="ml-0.5 text-[11px] font-normal text-zinc-500">
                        {item.cadence}
                      </span>
                    </span>
                  </div>
                  <h3 className="text-xl font-bold">{item.name}</h3>
                  <p className="mt-2 min-h-10 text-sm leading-relaxed text-zinc-600">
                    {item.description}
                  </p>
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
                <p className="mb-2 text-[10px] font-bold tracking-[0.18em] text-[#F3C96A]">
                  PREFER TO PAY ONCE? · ONE-TIME LIFETIME LICENSE
                </p>
                <div className="flex flex-wrap items-baseline gap-2">
                  <p className="font-mono text-4xl font-bold text-white">
                    KSh {LIFETIME_BASE_PRICE_KSH.toLocaleString('en-KE')}–
                    {LIFETIME_ALL_THREE_PRICE_KSH.toLocaleString('en-KE')}
                  </p>
                  <p className="text-sm font-medium text-emerald-50/75">
                    one-time · own forever
                  </p>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-emerald-50/80">
                  Pay once via M-Pesa Paybill or Bank/PesaLink on our website — never worry about
                  monthly renewals again. Or start flexibly from KSh {BASE_DASHBOARD_PRICE_KSH}/mo.
                </p>
                <div className="mt-5 flex flex-wrap gap-2.5">
                  <Link
                    href="/billing?cycle=lifetime"
                    className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-[#E49B0F] px-4 text-xs font-bold uppercase tracking-[0.06em] text-zinc-950 transition-colors hover:bg-[#F3C96A]"
                  >
                    Explore One-Time Lifetime <ArrowRight aria-hidden="true" className="size-3.5" />
                  </Link>
                  <Link
                    href="/billing"
                    className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-white/25 px-4 text-xs font-bold uppercase tracking-[0.06em] text-white transition-colors hover:border-[#F3C96A] hover:text-[#F3C96A]"
                  >
                    Compare all plans
                  </Link>
                </div>
              </div>
              <div className="flex flex-col justify-between border border-zinc-200 bg-white p-5 text-xs leading-relaxed text-zinc-600 sm:p-6">
                <div>
                  <p className="font-bold text-zinc-900">Membership &amp; one-time license terms</p>
                  <ul className="mt-2.5 list-disc space-y-1.5 pl-4">
                    <li>
                      <strong>7-day free trial:</strong> Explore all three dashboards with zero
                      automatic billing when day 7 ends.
                    </li>
                    <li>
                      <strong>Flexible cycles:</strong> Monthly (KSh {BASE_DASHBOARD_PRICE_KSH}–
                      {ALL_THREE_DASHBOARDS_PRICE_KSH}), Annual Pass (KSh{' '}
                      {ANNUAL_BASE_PRICE_KSH.toLocaleString('en-KE')}–
                      {ANNUAL_ALL_THREE_PRICE_KSH.toLocaleString('en-KE')}/yr, 2 months free), or
                      One-Time Lifetime (KSh {LIFETIME_BASE_PRICE_KSH.toLocaleString('en-KE')}–
                      {LIFETIME_ALL_THREE_PRICE_KSH.toLocaleString('en-KE')} once).
                    </li>
                    <li>
                      <strong>Web-managed billing:</strong> Paid via M-Pesa Paybill or Bank/PesaLink
                      on our website outside the Android app; unlocked workspaces sync seamlessly to
                      your mobile login.
                    </li>
                  </ul>
                </div>
                <p className="mt-3 text-[11px] text-zinc-500">
                  See our{' '}
                  <Link
                    href="/terms"
                    className="font-semibold text-[#004700] underline underline-offset-4"
                  >
                    Terms of Service
                  </Link>{' '}
                  and{' '}
                  <Link
                    href="/privacy"
                    className="font-semibold text-[#004700] underline underline-offset-4"
                  >
                    Privacy Policy
                  </Link>{' '}
                  for full details.
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-start gap-3 border-l-2 border-[#E49B0F] bg-[#F1F2EB] p-4 sm:items-center">
              <ArrowRightLeft
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-[#004700] sm:mt-0"
              />
              <p className="text-xs leading-relaxed text-zinc-600">
                Add or remove dashboards anytime on the web billing page — one OleraiRanchly login
                unlocks your active roles across desktop and mobile.
              </p>
            </div>
          </div>
        </section>
      )}

      <footer className="bg-[#063D2D] text-emerald-50">
        <div className="mx-auto grid w-full min-w-0 gap-9 px-4 py-10 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center lg:px-8">
          <Link
            href={isAndroidApp ? '/portal' : '/'}
            aria-label="OleraiRanchly home"
            className="flex items-center justify-self-start"
          >
            <BrandLogo theme="dark" size={48} subtitle="MEMBER WORKSPACE" />
          </Link>
          <nav
            aria-label="Portal footer"
            className="flex max-w-full flex-wrap items-center gap-x-6 gap-y-3 text-sm font-medium text-emerald-50/80 md:justify-end"
          >
            <Link href="#workspaces" className="transition-colors hover:text-[#F3C96A]">
              Workspaces
            </Link>
            {!isAndroidApp && (
              <>
                <Link href="#pricing" className="transition-colors hover:text-[#F3C96A]">
                  Pricing
                </Link>
                <Link href="/billing" className="transition-colors hover:text-[#F3C96A]">
                  Web Billing
                </Link>
              </>
            )}
            <Link href="/privacy" className="transition-colors hover:text-[#F3C96A]">
              Privacy
            </Link>
            <Link href="/terms" className="transition-colors hover:text-[#F3C96A]">
              Terms
            </Link>
            <Link href="/account-deletion" className="transition-colors hover:text-[#F3C96A]">
              Delete account
            </Link>
            {!isAndroidApp && (
              <Link href="/" className="transition-colors hover:text-[#F3C96A]">
                Main site
              </Link>
            )}
          </nav>
        </div>
        <div className="border-t border-white/15">
          <div className="mx-auto flex w-full min-w-0 flex-col gap-2 px-4 py-4 text-xs text-emerald-100/60 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
            <span>© 2026 OleraiRanchly</span>
            <span>Built for the people behind every herd.</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
