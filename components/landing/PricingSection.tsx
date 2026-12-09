import Link from 'next/link';
import { ArrowRight, Check, ShieldCheck } from 'lucide-react';
import StartFreeTrigger from '@/components/auth/StartFreeTrigger';

const PRICING_ROWS = [
  {
    plan: '7-Day Free Trial',
    detail:
      'Full access across Farmer, Veterinarian, and Agro-Vet dashboards. No payment card required and no automatic billing.',
    price: 'Free',
    cadence: 'First 7 days',
    badge: null,
    highlight: false,
  },
  {
    plan: '1 Workspace (Primary Role)',
    detail:
      'Choose Farmer, Veterinarian, or Agro-Vet with every tool inside that workspace unlocked across web and Android.',
    price: 'KSh 100',
    cadence: 'per month',
    badge: 'Base plan',
    highlight: false,
  },
  {
    plan: 'Each Additional Workspace (+1 Role)',
    detail:
      'Add a second workspace for +KSh 50/month (KSh 150/month for any 2 dashboards under one account).',
    price: '+KSh 50',
    cadence: 'per extra role',
    badge: 'Add-on',
    highlight: false,
  },
  {
    plan: 'All 3 Dashboards (Full Suite)',
    detail:
      'Farmer + Veterinarian + Agro-Vet combined (KSh 100 base + KSh 50 + KSh 50) under one Olerai Ranchly login.',
    price: 'KSh 200',
    cadence: 'per month',
    badge: 'Complete suite',
    highlight: true,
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
            Start with a 7-day free trial. Pay only for the workspaces you use.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-zinc-600 sm:text-base">
            Every new account begins with a <strong>7-day free trial</strong> with no automatic
            billing when day 7 ends. Afterward, activate your first dashboard for{' '}
            <strong>KSh 100/month</strong>, add any extra dashboard for{' '}
            <strong>+KSh 50/month</strong>, or unlock all three together for{' '}
            <strong>KSh 200/month</strong>.
          </p>

          <ul className="mt-6 space-y-2.5 text-sm text-zinc-700">
            <li className="flex items-start gap-2.5">
              <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#063D2D]" />
              <span>
                <strong>1 role = KSh 100</strong> · <strong>2 roles = KSh 150</strong> ·{' '}
                <strong>All 3 roles = KSh 200/month</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#063D2D]" />
              <span>
                Sign up and manage your plan on the <strong>Olerai Ranchly website</strong>, then
                simply log into the Android app to access your purchased dashboard(s).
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
              Starting free 7 days trial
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
                  className={`flex flex-col justify-between gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-6 sm:py-5 ${
                    row.highlight ? 'bg-[#FFF9EA]/90' : ''
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-zinc-950">{row.plan}</h3>
                      {row.badge && (
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] ${
                            row.highlight
                              ? 'bg-[#063D2D] text-[#F3C96A]'
                              : 'bg-[#EAF1E6] text-[#063D2D]'
                          }`}
                        >
                          {row.badge}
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
              All amounts are shown in Kenyan shillings (KES). Memberships are paid and managed on
              the Olerai Ranchly website — your Android app automatically unlocks every dashboard
              active on your account when you log in.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
