import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  ArrowRight,
  BadgeCheck,
  Beef,
  Check,
  CheckCircle2,
  Compass,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import BrandLogo from '@/components/brand/BrandLogo';
import MotionRanchBackdrop from '@/components/visuals/MotionRanchBackdrop';
import { ANDROID_APP_COOKIE, isAndroidAppRequest } from '@/lib/appMode';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { getVerifiedClaims } from '@/lib/supabase/session';
import { extractFirstName } from '@/lib/userDisplayName';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Account verified | Olerai Ranchly',
  description:
    'Your Olerai Ranchly account is verified and ready. Choose your workspace and follow your quick-start next steps.',
  robots: {
    index: false,
    follow: false,
  },
};

const NEXT_STEPS = [
  {
    number: '01',
    icon: Compass,
    title: 'Choose your starting workspace',
    description:
      'Pick Farmer, Veterinarian, or Agro-Vet below. Your single account unlocks all three, and you can switch anytime from the sidebar.',
  },
  {
    number: '02',
    icon: UserCheck,
    title: 'Complete your profile & first record',
    description:
      'Add your farm or clinic details, log your first animal or milk yield, publish consultation slots, or list your first shop item.',
  },
  {
    number: '03',
    icon: Sparkles,
    title: 'Connect across the network',
    description:
      'Book verified county vets, receive live farmer storefront orders, join the livestock Q&A community, and access finance & cover partners.',
  },
] as const;

const WORKSPACES = [
  {
    number: '01',
    role: 'FARMER',
    title: 'Farmer dashboard',
    cta: 'Start as Farmer',
    href: '/dashboard/farmer',
    icon: Beef,
    accent: 'text-[#004700]',
    iconSurface: 'bg-[#EAF1E6]',
    edge: 'border-t-[#004700]',
    quickStarts: [
      'Register your first animal with tag, breed & photo',
      'Record daily AM/PM milk yields & treatments',
      'Book county vets or order agro-vet supplies',
    ],
  },
  {
    number: '02',
    role: 'VETERINARIAN',
    title: 'Veterinarian dashboard',
    cta: 'Start as Veterinarian',
    href: '/dashboard/veterinarian',
    icon: Stethoscope,
    accent: 'text-[#A9462D]',
    iconSurface: 'bg-[#F8EAE4]',
    edge: 'border-t-[#A9462D]',
    quickStarts: [
      'Set up your county practice & availability slots',
      'Log clinical patients & drug withdrawal timelines',
      'Accept and confirm farmer visit bookings live',
    ],
  },
  {
    number: '03',
    role: 'AGRO-VET',
    title: 'Agro-Vet dashboard',
    cta: 'Start as Agro-Vet',
    href: '/dashboard/agro-chemist',
    icon: ShoppingCart,
    accent: 'text-[#9A6600]',
    iconSurface: 'bg-[#FFF1D0]',
    edge: 'border-t-[#E49B0F]',
    quickStarts: [
      'Publish stock directly to the Farmer Marketplace',
      'Ring up walk-in POS sales & track batch expiry',
      'Fulfill live online farmer orders from one queue',
    ],
  },
] as const;

export default async function AccountVerifiedPage({
  searchParams,
}: {
  searchParams: Promise<{ source?: string | string[] }>;
}) {
  if (!getSupabasePublicConfig()) redirect('/login?authError=configuration');

  const supabase = await createClient();
  if (!supabase) redirect('/login?authError=configuration');

  const { claims, error } = await getVerifiedClaims(supabase);
  if (error || !claims) {
    redirect('/login?authError=unauthorized&next=%2Faccount%2Fverified');
  }

  const [params, cookieStore, headerStore, userRes] = await Promise.all([
    searchParams,
    cookies(),
    headers(),
    supabase.auth.getUser().catch(() => ({ data: { user: null } })),
  ]);

  const isAndroidApp = isAndroidAppRequest({
    cookieValue: cookieStore.get(ANDROID_APP_COOKIE)?.value,
    sourceParam: params.source,
    requestedWith: headerStore.get('x-requested-with'),
    referer: headerStore.get('referer'),
    userAgent: headerStore.get('user-agent'),
  });

  const user = userRes.data.user;
  const email =
    (typeof user?.email === 'string' && user.email) ||
    (typeof claims.email === 'string' ? claims.email : '');
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const metaFirst = typeof meta.first_name === 'string' ? meta.first_name.trim() : '';
  const metaFull = typeof meta.full_name === 'string' ? meta.full_name.trim() : '';
  const firstName = extractFirstName([metaFirst, metaFull], email, 'there');

  return (
    <main className="flex min-h-dvh flex-col bg-[#F1F2EB] text-zinc-950">
      <header className="relative z-10 border-b border-zinc-200/80 bg-[#FCFBF7]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link
            href={isAndroidApp ? '/portal' : '/'}
            aria-label="Olerai Ranchly home"
            className="flex min-w-0 shrink-0 items-center"
          >
            <BrandLogo theme="light" size={40} priority showTagline />
          </Link>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <span className="hidden items-center gap-1.5 rounded-full bg-[#EAF1E6] px-3 py-1 text-[11px] font-bold tracking-[0.08em] text-[#004700] sm:inline-flex">
              <BadgeCheck aria-hidden="true" className="size-3.5" />
              Account verified
            </span>
            <Link
              href="/portal#workspaces"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-sm bg-[#063D2D] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#004700]"
            >
              <span>Portal</span>
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <section className="relative isolate overflow-hidden bg-[#063D2D] text-white">
        <MotionRanchBackdrop showPhoto showGrid intensity="rich" />
        <div className="relative z-10 mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:px-8 lg:py-16">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#F3C96A]/35 bg-[#E49B0F]/15 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#F3C96A]">
              <BadgeCheck aria-hidden="true" className="size-4 shrink-0" />
              Account created &amp; email verified
            </div>

            <h1 className="mt-5 max-w-2xl text-3xl font-bold leading-[1.1] sm:text-5xl">
              Welcome to Olerai Ranchly{firstName !== 'there' ? `, ${firstName}` : ''}.{' '}
              <span className="font-serif font-medium italic text-[#F3C96A]">
                Your account is ready.
              </span>
            </h1>

            <p className="mt-4 max-w-xl text-sm leading-relaxed text-emerald-50/85 sm:text-base">
              Your email has been confirmed and your <strong>7-day free trial</strong> is now active
              across Farmer, Veterinarian, and Agro-Vet workspaces. Pick where you want to start
              below.
            </p>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                href="#choose-workspace"
                className="inline-flex min-h-12 items-center justify-between gap-4 rounded-sm bg-[#E49B0F] px-5 py-3 text-sm font-bold text-zinc-950 transition-colors hover:bg-[#F3C96A] sm:justify-center"
              >
                <span>Choose your workspace</span>
                <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
              </Link>
              <Link
                href="/portal#workspaces"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-sm border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/15"
              >
                <span>Open Member Portal</span>
              </Link>
            </div>
          </div>

          <div className="rounded-md border border-white/20 bg-[#042B20]/75 p-5 backdrop-blur-sm sm:p-6">
            <div className="flex items-center justify-between border-b border-white/15 pb-3.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#F3C96A]">
                Verification summary
              </p>
              <ShieldCheck aria-hidden="true" className="size-4 text-[#F3C96A]" />
            </div>

            <ul className="mt-4 space-y-3 text-sm text-emerald-50/90">
              <li className="flex items-start gap-3">
                <CheckCircle2
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-[#F3C96A]"
                />
                <div className="min-w-0">
                  <p className="font-semibold text-white">Email confirmed</p>
                  {email && (
                    <p className="break-all text-xs text-emerald-100/75">{email}</p>
                  )}
                </div>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-[#F3C96A]"
                />
                <div>
                  <p className="font-semibold text-white">7-day free trial activated</p>
                  <p className="text-xs text-emerald-100/75">
                    No payment card required and no automatic billing when day 7 ends.
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-[#F3C96A]"
                />
                <div>
                  <p className="font-semibold text-white">Three workspaces · one login</p>
                  <p className="text-xs text-emerald-100/75">
                    Farmer, Veterinarian, and Agro-Vet dashboards are ready immediately.
                  </p>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 lg:px-8">
        <section aria-labelledby="next-steps-heading" className="py-10 sm:py-14">
          <div className="mb-7 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#004700]">
                YOUR NEXT STEPS
              </p>
              <h2
                id="next-steps-heading"
                className="text-2xl font-bold leading-tight text-zinc-950 sm:text-3xl"
              >
                Get up and running in 3 simple steps
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-zinc-600">
              Everything syncs automatically across your phone and desktop browser.
            </p>
          </div>

          <ol className="grid gap-4 md:grid-cols-3">
            {NEXT_STEPS.map((step) => (
              <li
                key={step.number}
                className="flex flex-col rounded-md border border-zinc-200 bg-[#FCFBF7] p-5 shadow-[0_10px_28px_rgba(6,61,45,0.04)]"
              >
                <div className="mb-4 flex items-center justify-between">
                  <span className="flex size-10 items-center justify-center rounded-sm bg-[#EAF1E6] text-[#004700]">
                    <step.icon aria-hidden="true" className="size-5" strokeWidth={1.8} />
                  </span>
                  <span className="font-mono text-xs font-bold tracking-[0.14em] text-zinc-400">
                    STEP {step.number}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-zinc-950">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600">{step.description}</p>
              </li>
            ))}
          </ol>
        </section>

        <section
          id="choose-workspace"
          aria-labelledby="launch-workspace-heading"
          className="border-t border-zinc-200 py-10 sm:py-14"
        >
          <div className="mb-7 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A6600]">
                READY TO LAUNCH
              </p>
              <h2
                id="launch-workspace-heading"
                className="text-2xl font-bold leading-tight text-zinc-950 sm:text-3xl"
              >
                Open your first workspace now
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-zinc-600">
              Not sure where to begin? Start with your primary role — you can switch anytime.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {WORKSPACES.map((workspace) => (
              <article
                key={workspace.number}
                className={`group flex flex-col rounded-md border border-zinc-200 border-t-[3px] bg-[#FCFBF7] p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-[0_14px_30px_rgba(24,24,27,0.08)] sm:p-6 ${workspace.edge}`}
              >
                <div className="mb-5 flex items-center justify-between">
                  <span
                    className={`flex size-11 items-center justify-center rounded-sm ${workspace.iconSurface}`}
                  >
                    <workspace.icon
                      aria-hidden="true"
                      className={`size-5 ${workspace.accent}`}
                      strokeWidth={1.8}
                    />
                  </span>
                  <span className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-semibold text-zinc-400">
                      {workspace.number}
                    </span>
                    <span className={`text-[10px] font-bold tracking-[0.15em] ${workspace.accent}`}>
                      {workspace.role}
                    </span>
                  </span>
                </div>

                <h3 className="text-xl font-bold text-zinc-950">{workspace.title}</h3>
                <ul className="mt-4 mb-6 space-y-2.5 text-sm text-zinc-600">
                  {workspace.quickStarts.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check
                        aria-hidden="true"
                        className="mt-0.5 size-4 shrink-0 text-[#004700]"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <Link
                  href={workspace.href}
                  className="mt-auto flex min-h-12 items-center justify-between gap-2 rounded-md bg-[#E49B0F] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.06em] text-zinc-950 transition-colors hover:bg-[#F3C96A]"
                >
                  <span>{workspace.cta}</span>
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4 shrink-0 transition-transform group-hover:translate-x-1"
                  />
                </Link>
              </article>
            ))}
          </div>

          <div className="mt-8 rounded-md border-l-2 border-[#E49B0F] bg-[#FCFBF7] p-4 text-xs leading-relaxed text-zinc-600 sm:p-5">
            {isAndroidApp ? (
              <p>
                <strong className="text-zinc-950">Your 7-day free trial is active:</strong> Enjoy
                full access to Farmer, Veterinarian, and Agro-Vet workspaces. Digital memberships
                are not purchased inside this Android app and can be managed on our website in your
                browser whenever you choose.
              </p>
            ) : (
              <p>
                <strong className="text-zinc-950">Transparent trial &amp; pricing:</strong> Enjoy 7
                full days of unrestricted access across all three dashboards with zero card
                required. After day 7, continue on the web at <strong>KSh 100/month</strong> for 1
                workspace, <strong>+KSh 50/month</strong> per extra workspace (
                <strong>KSh 150</strong> for 2 · <strong>KSh 200/month</strong> for all 3) — synced
                automatically to your Android login.
              </p>
            )}
          </div>
        </section>
      </div>

      <footer className="border-t border-zinc-200 bg-[#FCFBF7]">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-5 text-xs text-zinc-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>© 2026 Olerai Ranchly</span>
          <nav aria-label="Account links" className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link href="/portal#workspaces" className="font-medium text-zinc-700 hover:text-[#004700]">
              Member portal
            </Link>
            <Link href="/privacy" className="hover:text-[#004700]">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-[#004700]">
              Terms of Service
            </Link>
            <Link href="/account-deletion" className="hover:text-[#004700]">
              Delete account
            </Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}
