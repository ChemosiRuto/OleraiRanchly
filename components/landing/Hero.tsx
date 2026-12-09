import Link from 'next/link';
import { ArrowDownRight, ArrowRight } from 'lucide-react';
import StartFreeTrigger from '@/components/auth/StartFreeTrigger';
import HeroMotionBackdrop from './HeroMotionBackdrop';
import HeroWorkspaceDock from './HeroWorkspaceDock';

const HERO_SPECS = [
  { value: '7-day trial', label: 'Free full access to all 3 workspaces' },
  { value: 'KSh 100–200', label: 'KSh 100 base + KSh 50 per extra role' },
  { value: '1 account', label: 'Web billing synced to your Android login' },
] as const;

export default function Hero() {
  return (
    <section
      aria-label="Olerai Ranchly overview"
      className="relative flex min-h-[calc(100svh-4rem)] w-full flex-col justify-between overflow-hidden bg-[#031710] text-white md:min-h-[640px] lg:h-[calc(100svh-4rem)] lg:min-h-[660px] lg:max-h-[835px]"
    >
      {/* Dynamic full-width motion-driven Rift Valley sunrise photography */}
      <HeroMotionBackdrop />

      {/* Main Hero Content */}
      <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 items-end px-4 pb-4 pt-[clamp(260px,36svh,315px)] sm:px-6 md:items-center md:py-10 lg:px-8 lg:py-12">
        <div className="w-full max-w-xl lg:max-w-[37rem]">
          <p className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#F3C96A] sm:gap-2.5 sm:text-[11px] sm:tracking-[0.2em]">
            <span className="h-px w-5 bg-[#E49B0F] sm:w-8" />
            Kenya Livestock Platform · 47 Counties
          </p>

          <h1 className="mt-2.5 text-[1.72rem] font-bold leading-[1.07] tracking-[-0.03em] text-white sm:mt-3.5 sm:text-5xl lg:text-[3.35rem]">
            One connected platform for{' '}
            <span className="text-[#F3C96A]">farmers, vets, and agro-vets.</span>
          </h1>

          <p className="mt-2.5 max-w-lg text-[13px] leading-relaxed text-emerald-50/90 sm:mt-4 sm:text-base lg:text-[1.0625rem]">
            Manage herd health and daily milk yields, publish and book veterinary visits, and run
            an online agro-vet storefront with walk-in POS — three live workspaces under one
            account.
          </p>

          <div className="mt-4 flex flex-col items-stretch gap-2 sm:mt-6 sm:flex-row sm:items-center sm:gap-3">
            <StartFreeTrigger className="h-11 rounded-md bg-[#E49B0F] px-5 text-sm font-bold text-zinc-950 shadow-lg shadow-black/25 transition-colors hover:bg-[#F3C96A] sm:h-12 sm:px-7">
              Starting free 7 days trial
              <ArrowRight aria-hidden="true" className="ml-2 size-4" />
            </StartFreeTrigger>

            <a
              href="#workspaces"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-white/25 bg-[#031710]/45 px-5 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:border-[#F3C96A]/70 hover:bg-[#031710]/70 sm:h-12"
            >
              Inspect all 3 workspaces
              <ArrowDownRight aria-hidden="true" className="size-4 text-[#F3C96A]" />
            </a>
          </div>

          <p className="mt-2.5 text-[11px] text-emerald-50/75 sm:mt-3 sm:text-xs">
            Already registered?{' '}
            <Link
              href="/login"
              className="font-semibold text-[#F3C96A] underline decoration-[#F3C96A]/45 underline-offset-4 hover:decoration-[#F3C96A]"
            >
              Sign in to your workspace
            </Link>
            {' '}· No payment card required.
          </p>

          {/* Clean hairline specs on tablet/desktop */}
          <dl className="mt-6 hidden grid-cols-3 divide-x divide-white/15 border-t border-white/15 pt-4 md:grid">
            {HERO_SPECS.map((spec, index) => (
              <div
                key={spec.value}
                className={index === 0 ? 'pr-4' : index === 1 ? 'px-4' : 'pl-4'}
              >
                <dt className="font-mono text-sm font-bold text-white">{spec.value}</dt>
                <dd className="mt-0.5 text-xs leading-snug text-emerald-50/75">{spec.label}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* Full-width architectural 3-workspace dock anchored across bottom edge */}
      <HeroWorkspaceDock />
    </section>
  );
}
