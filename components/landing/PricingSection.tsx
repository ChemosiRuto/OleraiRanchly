import Link from 'next/link';
import { ArrowRight, Check, ShieldCheck } from 'lucide-react';
import StartFreeTrigger from '@/components/auth/StartFreeTrigger';

const PRICING_ROWS = [
  {
    plan: 'Farmer Core',
    detail: 'Core herd record-keeping, marketplace browsing, and community Q&A for farmers.',
    price: 'Free',
    cadence: 'Forever for farmers',
    highlight: false,
  },
  {
    plan: 'Single Pro Workspace',
    detail: 'Full Pro access for your first role — Farmer, Veterinarian, or Agro-Vet.',
    price: 'KSh 100',
    cadence: 'per month',
    highlight: true,
  },
  {
    plan: 'Dual-Role Bundle',
    detail: 'Any two Pro workspaces under one login (first role KSh 100 + second role KSh 50).',
    price: 'KSh 150',
    cadence: 'per month',
    highlight: false,
  },
  {
    plan: 'All-Access Bundle',
    detail: 'Complete Farmer + Veterinarian + Agro-Vet Pro access on one account.',
    price: 'KSh 200',
    cadence: 'per month',
    highlight: false,
  },
] as const;

export default function PricingSection() {
  return (
    <section
      id="pricing"
      className="scroll-mt-20 border-b border-zinc-900/10 bg-[#F7F6F1] py-16 sm:py-20 lg:py-24"
      aria-labelledby="pricing-heading"
    >
      <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16 lg:px-8">
        {/* Left: Clear Positioning & Billing Transparency */}
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#9A6600]">
            Transparent Kenyan Pricing
          </p>
          <h2
            id="pricing-heading"
            className="mt-2.5 text-3xl font-bold tracking-[-0.025em] leading-tight text-zinc-950 sm:text-4xl"
          >
            Start with 40 days of full access. Pay only for what you use.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-zinc-600 sm:text-base">
            Every new account begins with <strong>40 days of starter access</strong> (including 10
            bonus days) with no automatic billing when day 40 ends. Farmers keep core herd tools
            free, and any Pro role starts at KSh 100/month.
          </p>

          <ul className="mt-6 space-y-2.5 text-sm text-zinc-700">
            <li className="flex items-start gap-2.5">
              <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#063D2D]" />
              <span>Add or pause extra roles anytime from your Member Portal.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#063D2D]" />
              <span>
                Optional Android Pro subscriptions use <strong>Google Play Billing</strong>{' '}
                (supporting M-Pesa Xpress &amp; cards in Kenya).
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#063D2D]" />
              <span>
                Physical supplies, livestock sales, and on-farm vet visits settle directly outside
                the app with zero platform commission.
              </span>
            </li>
          </ul>

          <div className="mt-7 flex flex-wrap items-center gap-4">
            <StartFreeTrigger className="h-12 rounded-md bg-[#E49B0F] px-6 text-sm font-bold text-zinc-950 transition-colors hover:bg-[#F3C96A]">
              Start free — 40 days access
              <ArrowRight aria-hidden="true" className="ml-2 size-4" />
            </StartFreeTrigger>
            <Link
              href="/terms"
              className="text-xs font-semibold text-zinc-700 underline decoration-zinc-400 underline-offset-4 hover:text-[#063D2D]"
            >
              Read billing terms
            </Link>
          </div>
        </div>

        {/* Right: Clean Hairline Pricing Ledger (zero boxed pricing cards) */}
        <div className="min-w-0">
          <div className="border-y border-zinc-900/15 bg-white/70">
            <div className="flex items-center justify-between border-b border-zinc-900/10 px-4 py-3 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500 sm:px-6">
              <span>Plan &amp; role coverage</span>
              <span>Monthly (KES)</span>
            </div>

            <div className="divide-y divide-zinc-900/10">
              {PRICING_ROWS.map((row) => (
                <div
                  key={row.plan}
                  className={`flex flex-col justify-between gap-3 px-4 py-5 sm:flex-row sm:items-center sm:px-6 ${
                    row.highlight ? 'bg-[#FFF9EA]/90' : ''
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-zinc-950">{row.plan}</h3>
                      {row.highlight && (
                        <span className="rounded bg-[#063D2D] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#F3C96A]">
                          Most common
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-600 sm:text-sm">
                      {row.detail}
                    </p>
                  </div>
                  <div className="shrink-0 sm:text-right">
                    <p className="font-mono text-2xl font-bold text-zinc-950">{row.price}</p>
                    <p className="text-[11px] font-medium text-zinc-500">{row.cadence}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2.5 text-xs leading-relaxed text-zinc-600">
            <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#063D2D]" />
            <p>
              All subscription amounts are shown in Kenyan shillings (KES). Cancel or manage
              Android subscriptions anytime in Google Play &rarr; Payments &amp; subscriptions.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
