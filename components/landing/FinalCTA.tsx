import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import StartFreeTrigger from '@/components/auth/StartFreeTrigger';
import MotionRanchBackdrop from '@/components/visuals/MotionRanchBackdrop';

export default function FinalCTA() {
  return (
    <section
      className="relative isolate overflow-hidden border-b border-white/10 bg-[#063D2D] text-white"
      aria-labelledby="final-cta-heading"
    >
      <MotionRanchBackdrop showPhoto showGrid intensity="subtle" />
      <div className="relative z-10 mx-auto grid max-w-7xl gap-8 px-4 py-14 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:px-8">
        <div className="max-w-2xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#F3C96A]">
            Ready in under two minutes
          </p>
          <h2
            id="final-cta-heading"
            className="mt-2.5 text-3xl font-bold tracking-[-0.025em] leading-tight text-white sm:text-4xl"
          >
            Bring your herd, practice, or agro-vet shop onto one platform.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-emerald-50/80 sm:text-base">
            Create your account with email and choose your workspace immediately. Start with a
            7-day free trial — no card required.
          </p>
        </div>

        <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
          <StartFreeTrigger className="h-12 rounded-md bg-[#E49B0F] px-6 text-sm font-bold text-zinc-950 transition-colors hover:bg-[#F3C96A]">
            Starting free 7 days trial
            <ArrowRight aria-hidden="true" className="ml-2 size-4" />
          </StartFreeTrigger>
          <Link
            href="/login"
            className="inline-flex h-12 items-center justify-center rounded-md border border-white/25 px-5 text-sm font-semibold text-white transition-colors hover:border-[#F3C96A] hover:text-[#F3C96A]"
          >
            Log in
          </Link>
        </div>
      </div>
    </section>
  );
}
