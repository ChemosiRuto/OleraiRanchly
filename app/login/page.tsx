import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { ArrowLeft, ArrowRight, Beef, ShoppingBasket, Stethoscope } from 'lucide-react';
import LoginCard from '@/components/auth/LoginCard';
import BrandLogo from '@/components/brand/BrandLogo';
import MotionRanchBackdrop from '@/components/visuals/MotionRanchBackdrop';
import { ANDROID_APP_COOKIE, isAndroidAppRequest } from '@/lib/appMode';
import { sanitizeInternalRedirectPath } from '@/lib/security';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { getVerifiedClaims } from '@/lib/supabase/session';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Log in | OleraiRanchly',
  description: 'Log in to your OleraiRanchly workspace across Farmers, Veterinarians, and Agro-Vets.',
};

const roles = [
  { number: '01', label: 'FARMERS', icon: Beef },
  { number: '02', label: 'VETERINARIANS', icon: Stethoscope },
  { number: '03', label: 'AGRO-VETS', icon: ShoppingBasket },
];

type LoginPageProps = {
  searchParams: Promise<{
    authError?: string | string[];
    next?: string | string[];
    source?: string | string[];
  }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const [{ authError, next, source }, cookieStore, headerStore] = await Promise.all([
    searchParams,
    cookies(),
    headers(),
  ]);

  const isAndroidApp = isAndroidAppRequest({
    cookieValue: cookieStore.get(ANDROID_APP_COOKIE)?.value,
    sourceParam: source,
    requestedWith: headerStore.get('x-requested-with'),
    referer: headerStore.get('referer'),
    userAgent: headerStore.get('user-agent'),
  });

  const loginError = Array.isArray(authError) ? authError[0] : authError;
  const rawNext = Array.isArray(next) ? next[0] : next;
  const safeNext = rawNext ? sanitizeInternalRedirectPath(rawNext, '') || undefined : undefined;

  if (!loginError && getSupabasePublicConfig()) {
    const supabase = await createClient();
    if (supabase) {
      const { claims, error } = await getVerifiedClaims(supabase);
      if (!error && claims) {
        redirect(safeNext ?? (isAndroidApp ? '/portal' : '/portal#workspaces'));
      }
    }
  }

  return (
    <main className="flex min-h-dvh flex-col bg-[#F1F2EB] text-zinc-950">
      <header className="relative z-10 border-b border-zinc-200 bg-[#FCFBF7]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-10">
          <Link
            href={isAndroidApp ? '/login' : '/'}
            aria-label="OleraiRanchly home"
            className="flex min-w-0 shrink-0 items-center"
          >
            <BrandLogo theme="light" size={40} priority showTagline />
          </Link>
          {!isAndroidApp && (
            <Link
              href="/"
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-sm border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 transition-colors hover:border-[#004700] hover:text-[#004700]"
            >
              <ArrowLeft aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="sm:hidden">Home</span>
              <span className="hidden sm:inline">Back to main site</span>
            </Link>
          )}
        </div>
      </header>

      <div className="bg-[#063D2D] px-4 py-4 text-white lg:hidden">
        <div className="mx-auto flex max-w-md flex-col gap-2.5">
          <p className="flex items-center gap-2 text-[10px] font-bold tracking-[0.18em] text-[#F3C96A]">
            <span className="h-px w-6 bg-[#E49B0F]" />
            OLERAIRANCHLY / SECURE ACCESS
          </p>
          <div className="flex flex-wrap gap-1.5">
            {roles.map((role) => (
              <span
                key={role.number}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-semibold tracking-[0.08em] text-emerald-50"
              >
                <role.icon aria-hidden="true" className="size-3 text-[#F3C96A]" />
                {role.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="mx-auto grid w-full max-w-7xl flex-1 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="relative hidden overflow-hidden bg-[#063D2D] p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
          <MotionRanchBackdrop showPhoto showGrid intensity="rich" />
          <div className="relative z-10">
            <p className="mb-5 flex items-center gap-3 text-[10px] font-bold tracking-[0.2em] text-[#F3C96A]">
              <span className="h-px w-8 bg-[#E49B0F]" /> OLERAIRANCHLY / SECURE ACCESS
            </p>
            <h2 className="max-w-xl text-5xl font-bold leading-[1.08] xl:text-6xl">
              Back to work that{' '}
              <span className="font-serif font-medium italic text-[#F3C96A]">matters.</span>
            </h2>
            <p className="mt-5 max-w-md text-base leading-relaxed text-emerald-50/80">
              Your herd records, veterinary bookings, and agro-vet storefront are ready in one
              connected account.
            </p>
          </div>

          <div className="relative z-10 border-t border-white/20 pt-5">
            <p className="mb-3 text-[10px] font-bold tracking-[0.18em] text-emerald-50/55">
              ONE CONNECTED COMMUNITY
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {roles.map((role) => (
                <div
                  key={role.number}
                  className="flex items-center gap-2 border border-white/15 bg-white/5 px-3 py-3 backdrop-blur-xs"
                >
                  <role.icon aria-hidden="true" className="size-4 shrink-0 text-[#F3C96A]" />
                  <span className="text-[9px] font-semibold tracking-[0.08em] text-white">
                    {role.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <ArrowRight aria-hidden="true" className="absolute bottom-28 right-10 z-10 size-8 text-[#E49B0F]/50" />
        </section>

        <section className="flex flex-col items-center justify-between px-4 py-6 sm:px-8 sm:py-10 lg:justify-center lg:px-12">
          <div className="flex w-full flex-1 items-center justify-center">
            <LoginCard authError={loginError} nextPath={safeNext} isAndroidApp={isAndroidApp} />
          </div>

          <nav
            aria-label="Account legal links"
            className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-zinc-500"
          >
            <Link href="/privacy" className="transition-colors hover:text-[#004700]">
              Privacy Policy
            </Link>
            <Link href="/terms" className="transition-colors hover:text-[#004700]">
              Terms of Service
            </Link>
            <Link href="/account-deletion" className="transition-colors hover:text-[#004700]">
              Account Deletion
            </Link>
          </nav>
        </section>
      </div>
    </main>
  );
}
