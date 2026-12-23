'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Crown, ShieldCheck } from 'lucide-react';
import StartFreeTrigger from '@/components/auth/StartFreeTrigger';
import {
  ALL_BILLING_CYCLES,
  BILLING_CYCLE_META,
  type BillingCycle,
} from '@/lib/billing';

type PricingRow = {
  plan: string;
  detail: string;
  price: string;
  cadence: string;
  badge: string | null;
  highlight: boolean;
};

const ROWS_BY_CYCLE: Record<BillingCycle, readonly PricingRow[]> = {
  monthly: [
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
      plan: '2 Workspaces (+1 Extra Role)',
      detail:
        'Add a second workspace for +KSh 50/month (KSh 150/month for any 2 dashboards under one account).',
      price: 'KSh 150',
      cadence: 'per month',
      badge: '+KSh 50 add-on',
      highlight: false,
    },
    {
      plan: 'All 3 Dashboards (Full Suite)',
      detail:
        'Farmer + Veterinarian + Agro-Vet combined under one OleraiRanchly login with seamless cross-dashboard sync.',
      price: 'KSh 200',
      cadence: 'per month',
      badge: 'Complete suite',
      highlight: true,
    },
  ],
  annual: [
    {
      plan: '7-Day Free Trial',
      detail:
        'Try all three dashboards for 7 full days before choosing your Annual Pass. Zero auto-renewal.',
      price: 'Free',
      cadence: 'First 7 days',
      badge: null,
      highlight: false,
    },
    {
      plan: '1 Workspace · Annual Pass',
      detail:
        '12 full months for the price of 10 (save KSh 200 vs monthly) — aligned with dairy co-op and harvest cycles.',
      price: 'KSh 1,000',
      cadence: 'per year',
      badge: '2 months free',
      highlight: false,
    },
    {
      plan: '2 Workspaces · Annual Pass',
      detail:
        'Any two dashboards for a full year (save KSh 300 vs monthly) with zero monthly renewal reminders.',
      price: 'KSh 1,500',
      cadence: 'per year',
      badge: '2 months free',
      highlight: false,
    },
    {
      plan: 'All 3 Dashboards · Annual Pass',
      detail:
        'Full Farmer + Veterinarian + Agro-Vet suite for 365 days (save KSh 400 vs monthly) via M-Pesa Paybill or Bank/PesaLink.',
      price: 'KSh 2,000',
      cadence: 'per year',
      badge: 'Best annual value',
      highlight: true,
    },
  ],
  lifetime: [
    {
      plan: '1 Workspace · One-Time Lifetime',
      detail:
        'Pay once and own your Farmer, Veterinarian, or Agro-Vet workspace forever — zero recurring subscription fees.',
      price: 'KSh 2,500',
      cadence: 'one-time · forever',
      badge: 'Founding License',
      highlight: false,
    },
    {
      plan: '2 Workspaces · One-Time Lifetime',
      detail:
        'Permanent Founding access to any 2 dashboards (+KSh 1,000 per extra Lifetime dashboard anytime you expand).',
      price: 'KSh 3,500',
      cadence: 'one-time · forever',
      badge: '+KSh 1,000 add-on',
      highlight: false,
    },
    {
      plan: 'All 3 Dashboards · One-Time Lifetime',
      detail:
        'Own the entire OleraiRanchly suite (Farmer + Veterinarian + Agro-Vet) permanently with one M-Pesa Paybill or Bank/PesaLink payment.',
      price: 'KSh 4,500',
      cadence: 'one-time · forever',
      badge: 'Pay once · Own forever',
      highlight: true,
    },
  ],
};

export default function PricingSection() {
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const rows = ROWS_BY_CYCLE[cycle];
  const cycleMeta = BILLING_CYCLE_META[cycle];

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
            Pay monthly, save annually, or pay once and own forever.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-zinc-600 sm:text-base">
            Every new account begins with a <strong>7-day free trial</strong> with no automatic
            billing. Afterward, choose flexible <strong>Monthly</strong> plans (from{' '}
            <strong>KSh 100</strong>), an <strong>Annual Pass</strong> (2 months free), or a{' '}
            <strong>One-Time Lifetime License</strong> (from <strong>KSh 2,500 once</strong>) via
            M-Pesa Paybill or Direct Bank / PesaLink.
          </p>

          <ul className="mt-6 space-y-2.5 text-sm text-zinc-700">
            <li className="flex items-start gap-2.5">
              <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#063D2D]" />
              <span>
                <strong>Monthly:</strong> KSh 100 (1 role) · KSh 150 (2 roles) · KSh 200 (all 3).
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Crown aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#9A6600]" />
              <span>
                <strong>One-Time Lifetime:</strong> KSh 2,500 (1 role) · KSh 3,500 (2 roles) · KSh
                4,500 (all 3) — pay once, never pay monthly again.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#063D2D]" />
              <span>
                Managed exclusively on the <strong>OleraiRanchly website</strong> (M-Pesa Paybill or
                Bank/PesaLink) — your Android app automatically unlocks every active workspace when
                you sign in.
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

        {/* Right: Interactive Cycle Toggle + Hairline Pricing Ledger */}
        <div className="min-w-0">
          <div
            className="mb-3 grid grid-cols-3 gap-1.5 rounded-md border border-zinc-900/15 bg-white p-1"
            role="tablist"
            aria-label="Billing cycle"
          >
            {ALL_BILLING_CYCLES.map((cycleId) => {
              const meta = BILLING_CYCLE_META[cycleId];
              const active = cycle === cycleId;
              return (
                <button
                  key={cycleId}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCycle(cycleId)}
                  className={`flex flex-col items-center justify-center rounded px-2 py-2 text-center transition-colors ${
                    active
                      ? cycleId === 'lifetime'
                        ? 'bg-[#063D2D] text-[#F3C96A]'
                        : 'bg-[#063D2D] text-white'
                      : 'text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <span className="text-xs font-bold leading-tight">{meta.shortTitle}</span>
                  {meta.badge && (
                    <span
                      className={`mt-0.5 text-[9px] font-semibold uppercase tracking-[0.08em] ${
                        active ? 'text-[#F3C96A]' : 'text-[#004700]'
                      }`}
                    >
                      {meta.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="border-y border-zinc-900/15 bg-white/70">
            <div className="flex items-center justify-between border-b border-zinc-900/10 px-4 py-3 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500 sm:px-6">
              <span>Plan &amp; role coverage</span>
              <span>{cycleMeta.title} (KES)</span>
            </div>

            <div className="divide-y divide-zinc-900/10">
              {rows.map((row) => (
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
              All amounts are in Kenyan shillings (KES) with zero automatic billing. Physical
              supplies, livestock sales, and on-farm vet visits settle directly outside the app with
              zero platform commission.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
