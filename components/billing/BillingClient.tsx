'use client';

import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Beef,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Receipt,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import {
  ALL_BILLING_CYCLES,
  ALL_DASHBOARD_ROLES,
  BILLING_CYCLE_META,
  LIFETIME_EXTRA_ROLE_PRICE_KSH,
  describeSelectedPlan,
  formatBillingCycleLabel,
  formatDashboardRoleLabel,
  formatPaymentChannelLabel,
  normalizeDashboardRoles,
  type BankTransferPublicConfig,
  type BillingCycle,
  type PaybillPublicConfig,
  type PaymentChannel,
} from '@/lib/billing';
import type { DashboardRole } from '@/lib/dashboardAccess';

export type PaymentClaimRecord = {
  id: string;
  account_reference: string;
  payment_channel?: string | null;
  paybill_number: string | null;
  billing_cycle?: string | null;
  selected_roles: string[];
  mpesa_receipt: string;
  payer_phone: string;
  amount_ksh: number;
  period_days: number;
  status: 'pending_verification' | 'verified' | 'rejected';
  kra_etims_invoice_no: string | null;
  submitted_at: string;
  verified_at: string | null;
};

export type RoleAccessSummary = {
  role: DashboardRole;
  allowed: boolean;
  reason: string;
  isLifetime?: boolean;
  accessUntil?: string;
};

type BillingClientProps = {
  accountReference: string;
  paybillConfig: PaybillPublicConfig;
  bankConfig: BankTransferPublicConfig;
  initialClaims: PaymentClaimRecord[];
  roleAccess: RoleAccessSummary[];
  initialSelectedRoles: DashboardRole[];
  initialCycle?: BillingCycle;
};

const WORKSPACE_META: Record<
  DashboardRole,
  {
    title: string;
    subtitle: string;
    lifetimePitch: string;
    icon: typeof Beef;
    accent: string;
    surface: string;
  }
> = {
  farmer: {
    title: 'Farmer Dashboard',
    subtitle: 'Herd register, daily AM/PM milk yields, treatments, vet bookings & marketplace.',
    lifetimePitch: 'Pay once after a dairy or calf payout — protect herd records forever.',
    icon: Beef,
    accent: 'text-[#004700]',
    surface: 'bg-[#EAF1E6]',
  },
  veterinarian: {
    title: 'Veterinarian Dashboard',
    subtitle: 'Clinical patient records, withdrawal timelines, county slots & booking queue.',
    lifetimePitch: 'Covered by a single farm visit — zero monthly renewals to remember.',
    icon: Stethoscope,
    accent: 'text-[#A9462D]',
    surface: 'bg-[#F8EAE4]',
  },
  'agro-chemist': {
    title: 'Agro-Vet Dashboard',
    subtitle: 'Online farmer storefront, counter POS sales, expiry stock & supplier ledger.',
    lifetimePitch: 'Own your shop POS & ERP license outright with one business payment.',
    icon: ShoppingCart,
    accent: 'text-[#9A6600]',
    surface: 'bg-[#FFF1D0]',
  },
};

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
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

function formatClaimRoles(roles: string[] | null | undefined): string {
  const clean = normalizeDashboardRoles(roles ?? []);
  if (clean.length === 0) return 'Workspace Plan';
  if (clean.length === 3) return 'All 3 Dashboards';
  return clean.map((role) => formatDashboardRoleLabel(role)).join(' + ');
}

export default function BillingClient({
  accountReference,
  paybillConfig,
  bankConfig,
  initialClaims,
  roleAccess,
  initialSelectedRoles,
  initialCycle = 'monthly',
}: BillingClientProps) {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(initialCycle);
  const [paymentChannel, setPaymentChannel] = useState<PaymentChannel>(() =>
    !paybillConfig.isLive && bankConfig.isLive ? 'bank_pesalink' : 'mpesa_paybill',
  );
  const [selectedRoles, setSelectedRoles] = useState<DashboardRole[]>(() => {
    const clean = normalizeDashboardRoles(initialSelectedRoles);
    return clean.length > 0 ? clean : ['farmer'];
  });
  const [claims, setClaims] = useState<PaymentClaimRecord[]>(initialClaims);
  const [copiedField, setCopiedField] = useState<'paybill' | 'account' | 'bankAccount' | null>(null);
  const [mpesaReceipt, setMpesaReceipt] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const accessByRole = new Map(roleAccess.map((entry) => [entry.role, entry]));
  const existingLifetimeRoles = roleAccess
    .filter((entry) => entry.allowed && (entry.reason === 'lifetime' || entry.isLifetime))
    .map((entry) => entry.role);

  const plan = describeSelectedPlan(selectedRoles, billingCycle, existingLifetimeRoles);
  const activeRailIsLive =
    paymentChannel === 'mpesa_paybill' ? paybillConfig.isLive : bankConfig.isLive;
  const isAlreadyFullyLifetime =
    billingCycle === 'lifetime' && plan.isLifetimeUpgrade && plan.upgradableRoles.length === 0;

  const toggleRole = (role: DashboardRole) => {
    setSelectedRoles((current) => {
      if (current.includes(role)) {
        if (current.length === 1) return current; // Keep at least 1 workspace selected
        return current.filter((item) => item !== role);
      }
      return normalizeDashboardRoles([...current, role]);
    });
    if (errorMessage) setErrorMessage('');
  };

  const handleCopy = async (value: string, field: 'paybill' | 'account' | 'bankAccount') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((current) => (current === field ? null : current));
      }, 2000);
    } catch {
      // Clipboard API may be restricted in older browsers
    }
  };

  const handleSubmitClaim = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (selectedRoles.length === 0) {
      setErrorMessage('Select at least one dashboard to activate.');
      return;
    }
    if (isAlreadyFullyLifetime) {
      setErrorMessage('All selected dashboards already have permanent Lifetime access.');
      return;
    }

    setSubmitting(true);
    setErrorMessage('');
    setSuccessMessage('');

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch('/api/billing/paybill-claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          selectedRoles,
          billingCycle,
          paymentChannel,
          mpesaReceipt,
          payerPhone,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        claim?: PaymentClaimRecord;
        error?: string;
      } | null;

      if (!response.ok || !payload?.claim) {
        setErrorMessage(
          payload?.error ||
            'Could not submit your payment confirmation. Please check the reference and try again.',
        );
        return;
      }

      setClaims((current) => [payload.claim!, ...current]);
      setMpesaReceipt('');
      setPayerPhone('');
      setSuccessMessage(
        `Reference ${payload.claim.mpesa_receipt} recorded for ${plan.label} (${formatBillingCycleLabel(billingCycle)} · KSh ${plan.totalKsh.toLocaleString('en-KE')}). Once verified, those workspace(s) unlock immediately on web and when you sign into the Android app.`,
      );
    } catch {
      setErrorMessage('Network error while recording your payment reference. Please try again.');
    } finally {
      window.clearTimeout(timeoutId);
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Step 1: Payment Cadence Selector (Monthly · Annual Pass · One-Time Lifetime) */}
      <section className="rounded-md border border-zinc-200 bg-[#FCFBF7] p-5 shadow-[0_14px_40px_rgba(6,61,45,0.06)] sm:p-6">
        <div className="border-b border-zinc-200 pb-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#004700]">
            Step 1 · Choose How You Want to Pay
          </p>
          <h2 className="mt-1 text-xl font-bold text-zinc-950">
            Pay monthly, save with an Annual Pass, or pay once for Lifetime ownership
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-zinc-600 sm:text-sm">
            Zero automatic deductions on any tier. Prefer never renewing again? Pick{' '}
            <strong>One-Time Lifetime</strong> to unlock your chosen dashboard(s) permanently.
          </p>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {ALL_BILLING_CYCLES.map((cycleId) => {
            const meta = BILLING_CYCLE_META[cycleId];
            const isSelected = billingCycle === cycleId;
            const previewPrice = describeSelectedPlan(
              selectedRoles,
              cycleId,
              existingLifetimeRoles,
            ).totalKsh;
            const isLifetime = cycleId === 'lifetime';

            return (
              <button
                key={cycleId}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  setBillingCycle(cycleId);
                  if (errorMessage) setErrorMessage('');
                }}
                className={`relative flex flex-col rounded-md border p-4 text-left transition-all ${
                  isSelected
                    ? isLifetime
                      ? 'border-[#C5870A] bg-[#FFF9EA] ring-2 ring-[#E49B0F]/30'
                      : 'border-[#063D2D] bg-[#EAF1E6]/70 ring-2 ring-[#063D2D]/15'
                    : 'border-zinc-200 bg-white hover:border-zinc-400'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex size-8 shrink-0 items-center justify-center rounded-sm ${
                        isLifetime
                          ? 'bg-[#FFF1D0] text-[#9A6600]'
                          : cycleId === 'annual'
                            ? 'bg-[#EAF1E6] text-[#004700]'
                            : 'bg-zinc-100 text-zinc-700'
                      }`}
                    >
                      {isLifetime ? (
                        <Crown aria-hidden="true" className="size-4" />
                      ) : cycleId === 'annual' ? (
                        <Sparkles aria-hidden="true" className="size-4" />
                      ) : (
                        <Clock aria-hidden="true" className="size-4" />
                      )}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-zinc-950">{meta.title}</p>
                      {meta.badge && (
                        <span
                          className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            isLifetime
                              ? 'bg-[#063D2D] text-[#F3C96A]'
                              : 'bg-[#EAF1E6] text-[#004700]'
                          }`}
                        >
                          {meta.badge}
                        </span>
                      )}
                    </div>
                  </div>
                  <span
                    className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${
                      isSelected
                        ? isLifetime
                          ? 'border-[#C5870A] bg-[#C5870A] text-white'
                          : 'border-[#063D2D] bg-[#063D2D] text-white'
                        : 'border-zinc-300 bg-white'
                    }`}
                  >
                    {isSelected && <Check aria-hidden="true" className="size-3" />}
                  </span>
                </div>

                <p className="mt-3 font-mono text-2xl font-black text-zinc-950">
                  KSh {previewPrice.toLocaleString('en-KE')}
                  <span className="ml-1 font-sans text-[11px] font-medium text-zinc-500">
                    {meta.cadenceLabel}
                  </span>
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">{meta.tagline}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Step 2: Interactive Tiered Workspace Selector across Farmer, Vet & Agro-Vet */}
      <section className="rounded-md border border-zinc-200 bg-[#FCFBF7] p-5 shadow-[0_14px_40px_rgba(6,61,45,0.06)] sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-zinc-200 pb-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#004700]">
              Step 2 · Choose Your Dashboard(s)
            </p>
            <h2 className="mt-1 text-xl font-bold text-zinc-950">
              Select 1, 2, or all 3 connected workspaces
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-600 sm:text-sm">
              {billingCycle === 'lifetime' ? (
                <>
                  <strong>One-Time Founding License:</strong> KSh 2,500 for 1 dashboard · KSh 3,500
                  for 2 · KSh 4,500 for all 3. Already own 1 Lifetime dashboard? Add another anytime
                  for just <strong>+KSh {LIFETIME_EXTRA_ROLE_PRICE_KSH.toLocaleString('en-KE')}</strong>.
                </>
              ) : billingCycle === 'annual' ? (
                <>
                  <strong>Annual Pass (2 months free):</strong> KSh 1,000/yr for 1 dashboard · KSh
                  1,500/yr for 2 · KSh 2,000/yr for all 3.
                </>
              ) : (
                <>
                  <strong>Monthly:</strong> KSh 100/mo for 1 dashboard · +KSh 50/mo per extra
                  dashboard (KSh 150 for 2 · KSh 200/mo for all 3).
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {([1, 2, 3] as const).map((count) => {
              const presetRoles: DashboardRole[] =
                count === 1
                  ? ['farmer']
                  : count === 2
                    ? ['farmer', 'agro-chemist']
                    : [...ALL_DASHBOARD_ROLES];
              const presetPrice = describeSelectedPlan(
                presetRoles,
                billingCycle,
                existingLifetimeRoles,
              ).totalKsh;
              return (
                <button
                  key={count}
                  type="button"
                  onClick={() => setSelectedRoles(presetRoles)}
                  className={`rounded-sm border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                    plan.count === count
                      ? 'border-[#063D2D] bg-[#063D2D] text-white'
                      : 'border-zinc-300 bg-white text-zinc-700 hover:border-[#063D2D]'
                  }`}
                >
                  {count === 3 ? 'All 3' : `${count} Role${count > 1 ? 's' : ''}`} · KSh{' '}
                  {presetPrice.toLocaleString('en-KE')}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {ALL_DASHBOARD_ROLES.map((role) => {
            const meta = WORKSPACE_META[role];
            const Icon = meta.icon;
            const isSelected = selectedRoles.includes(role);
            const access = accessByRole.get(role);
            const isLifetimeOwned = Boolean(
              access?.allowed && (access.reason === 'lifetime' || access.isLifetime),
            );
            const statusText = isLifetimeOwned
              ? 'Lifetime'
              : access?.allowed && access.reason === 'free'
                ? 'Free Access'
                : access?.allowed && access.reason === 'paid'
                  ? 'Active Paid'
                  : access?.allowed
                    ? '7-Day Trial'
                    : 'Locked';

            return (
              <button
                key={role}
                type="button"
                aria-pressed={isSelected}
                onClick={() => toggleRole(role)}
                className={`flex flex-col rounded-md border p-4 text-left transition-all ${
                  isSelected
                    ? 'border-[#063D2D] bg-[#EAF1E6]/65 ring-2 ring-[#063D2D]/15'
                    : 'border-zinc-200 bg-white hover:border-zinc-400'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`flex size-10 shrink-0 items-center justify-center rounded-sm ${meta.surface}`}
                  >
                    <Icon aria-hidden="true" className={`size-5 ${meta.accent}`} />
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        isLifetimeOwned
                          ? 'bg-[#063D2D] text-[#F3C96A]'
                          : access?.allowed &&
                              (access.reason === 'paid' || access.reason === 'free')
                            ? 'bg-[#EAF1E6] text-[#004700]'
                            : access?.allowed
                              ? 'bg-[#FFF1D0] text-[#805500]'
                              : 'bg-zinc-100 text-zinc-500'
                      }`}
                    >
                      {isLifetimeOwned && <Crown aria-hidden="true" className="size-2.5" />}
                      {statusText}
                    </span>
                    <span
                      className={`flex size-5 items-center justify-center rounded-sm border ${
                        isSelected
                          ? 'border-[#063D2D] bg-[#063D2D] text-white'
                          : 'border-zinc-300 bg-white'
                      }`}
                    >
                      {isSelected && <Check aria-hidden="true" className="size-3.5" />}
                    </span>
                  </div>
                </div>

                <h3 className="mt-3 text-base font-bold text-zinc-950">{meta.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-600">{meta.subtitle}</p>
                {billingCycle === 'lifetime' && (
                  <p className="mt-2 border-t border-zinc-200/70 pt-2 text-[11px] font-medium text-[#7A5200]">
                    {meta.lifetimePitch}
                  </p>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-sm bg-[#063D2D] px-4 py-3.5 text-white">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#F3C96A]">
              {formatBillingCycleLabel(billingCycle)} · {plan.breakdown}
            </p>
            <p className="mt-0.5 text-sm font-bold text-white">{plan.label}</p>
            {plan.savingsNote && (
              <p className="mt-0.5 text-[11px] text-[#6EE7B7]">{plan.savingsNote}</p>
            )}
          </div>
          <div className="text-left sm:text-right">
            <p className="font-mono text-2xl font-black text-[#F3C96A]">
              KSh {plan.totalKsh.toLocaleString('en-KE')}
              <span className="ml-1 font-sans text-xs font-medium text-emerald-100/80">
                {plan.cadenceLabel}
              </span>
            </p>
            <p className="text-[11px] text-emerald-100/75">
              Unlocks on Web &amp; Android app automatically
            </p>
          </div>
        </div>
      </section>

      {/* Step 3: Dual Payment Channel Checkout (M-Pesa Paybill + Direct Bank / PesaLink) */}
      <section className="rounded-md border border-zinc-200 bg-[#FCFBF7] p-5 shadow-[0_14px_40px_rgba(6,61,45,0.06)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-[#EAF1E6] text-[#004700]">
              {paymentChannel === 'bank_pesalink' ? (
                <Building2 aria-hidden="true" className="size-5" />
              ) : (
                <Smartphone aria-hidden="true" className="size-5" />
              )}
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#004700]">
                Step 3 · Choose Payment Method (Web Only)
              </p>
              <h2 className="text-xl font-bold text-zinc-950">
                {activeRailIsLive
                  ? `Pay KSh ${plan.totalKsh.toLocaleString('en-KE')} via ${formatPaymentChannelLabel(paymentChannel)}`
                  : 'Pre-Launch Mode — Official Payment Channels Onboarding'}
              </h2>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
              activeRailIsLive
                ? 'bg-[#EAF1E6] text-[#004700]'
                : 'bg-[#FFF1D0] text-[#805500]'
            }`}
          >
            {activeRailIsLive ? (
              <>
                <CheckCircle2 aria-hidden="true" className="size-3.5" /> Channel Active
              </>
            ) : (
              <>
                <Clock aria-hidden="true" className="size-3.5" /> Pre-Launch Testing
              </>
            )}
          </span>
        </div>

        {/* Channel Switcher Tabs */}
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2" role="tablist" aria-label="Payment method">
          <button
            type="button"
            role="tab"
            aria-selected={paymentChannel === 'mpesa_paybill'}
            onClick={() => {
              setPaymentChannel('mpesa_paybill');
              if (errorMessage) setErrorMessage('');
            }}
            className={`flex items-center justify-between gap-3 rounded-sm border px-4 py-3 text-left transition-all ${
              paymentChannel === 'mpesa_paybill'
                ? 'border-[#063D2D] bg-[#EAF1E6]/70 ring-1 ring-[#063D2D]'
                : 'border-zinc-200 bg-white hover:border-zinc-400'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Smartphone aria-hidden="true" className="size-4 shrink-0 text-[#004700]" />
              <div>
                <p className="text-xs font-bold text-zinc-950">Lipa na M-Pesa Paybill</p>
                <p className="text-[11px] text-zinc-500">
                  Instant mobile payment · All cycles
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                paybillConfig.isLive
                  ? 'bg-[#EAF1E6] text-[#004700]'
                  : 'bg-[#FFF1D0] text-[#805500]'
              }`}
            >
              {paybillConfig.isLive ? 'Live' : 'Onboarding'}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={paymentChannel === 'bank_pesalink'}
            onClick={() => {
              setPaymentChannel('bank_pesalink');
              if (errorMessage) setErrorMessage('');
            }}
            className={`flex items-center justify-between gap-3 rounded-sm border px-4 py-3 text-left transition-all ${
              paymentChannel === 'bank_pesalink'
                ? 'border-[#063D2D] bg-[#EAF1E6]/70 ring-1 ring-[#063D2D]'
                : 'border-zinc-200 bg-white hover:border-zinc-400'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Building2 aria-hidden="true" className="size-4 shrink-0 text-[#063D2D]" />
              <div>
                <p className="text-xs font-bold text-zinc-950">Direct Bank / PesaLink</p>
                <p className="text-[11px] text-zinc-500">
                  Ideal for Annual &amp; One-Time Lifetime
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                bankConfig.isLive
                  ? 'bg-[#EAF1E6] text-[#004700]'
                  : 'bg-[#FFF1D0] text-[#805500]'
              }`}
            >
              {bankConfig.isLive ? 'Live' : 'Onboarding'}
            </span>
          </button>
        </div>

        {!activeRailIsLive ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-sm border-l-2 border-[#E49B0F] bg-[#FFF9EA] p-4 text-sm leading-relaxed text-zinc-700">
              <p className="font-bold text-zinc-950">
                No payment is required during our Pre-Launch observation phase.
              </p>
              <p className="mt-1">
                We are finalizing our <strong>{paybillConfig.businessName}</strong> Safaricom M-Pesa
                Paybill &amp; Direct Bank / PesaLink settlement setup. Once active, paying{' '}
                <strong>KSh {plan.totalKsh.toLocaleString('en-KE')}</strong> here for{' '}
                <strong>
                  {plan.label} ({formatBillingCycleLabel(billingCycle)})
                </strong>{' '}
                will unlock those exact dashboards across both web and Android.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-sm border border-zinc-200 bg-white p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                  Your Unique Payment Account Reference
                </p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <code className="font-mono text-lg font-bold tracking-wider text-[#063D2D]">
                    {accountReference}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopy(accountReference, 'account')}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-sm border border-zinc-300 bg-[#FCFBF7] px-3 text-xs font-semibold text-zinc-700 hover:border-[#004700] hover:text-[#004700]"
                  >
                    {copiedField === 'account' ? (
                      <>
                        <Check aria-hidden="true" className="size-3.5 text-[#004700]" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy aria-hidden="true" className="size-3.5" /> Copy
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-zinc-500">
                  Use this reference on M-Pesa Paybill or Bank/PesaLink transfers so your account
                  reconciles cleanly.
                </p>
              </div>

              <div className="rounded-sm border border-zinc-200 bg-white p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                  Selected Plan Total (Once Live)
                </p>
                <p className="mt-2 font-mono text-lg font-bold text-zinc-950">
                  KSh {plan.totalKsh.toLocaleString('en-KE')}{' '}
                  <span className="font-sans text-xs font-normal text-zinc-500">
                    {plan.cadenceLabel}
                  </span>
                </p>
                <p className="mt-1.5 text-xs text-zinc-500">
                  {plan.label} · {formatBillingCycleLabel(billingCycle)}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5 grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="space-y-4">
              {paymentChannel === 'mpesa_paybill' ? (
                <>
                  <p className="text-sm leading-relaxed text-zinc-600">
                    Pay <strong>KSh {plan.totalKsh.toLocaleString('en-KE')}</strong> via{' '}
                    <strong>M-Pesa Paybill</strong> for{' '}
                    <strong>
                      {plan.label} ({formatBillingCycleLabel(billingCycle)})
                    </strong>
                    , then submit your M-Pesa SMS confirmation code on the right.
                  </p>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-sm border border-zinc-200 bg-white p-3.5">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                        Paybill Business No.
                      </p>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <code className="font-mono text-xl font-black text-[#063D2D]">
                          {paybillConfig.paybillNumber}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopy(paybillConfig.paybillNumber!, 'paybill')}
                          className="inline-flex min-h-8 items-center gap-1 rounded-sm border border-zinc-300 px-2.5 text-[11px] font-semibold text-zinc-700 hover:border-[#004700]"
                        >
                          {copiedField === 'paybill' ? (
                            <Check aria-hidden="true" className="size-3.5 text-[#004700]" />
                          ) : (
                            <Copy aria-hidden="true" className="size-3.5" />
                          )}
                          {copiedField === 'paybill' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <p className="mt-1 text-[11px] text-zinc-500">{paybillConfig.businessName}</p>
                    </div>

                    <div className="rounded-sm border border-zinc-200 bg-white p-3.5">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                        Account Number
                      </p>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <code className="font-mono text-lg font-black text-[#063D2D]">
                          {accountReference}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopy(accountReference, 'account')}
                          className="inline-flex min-h-8 items-center gap-1 rounded-sm border border-zinc-300 px-2.5 text-[11px] font-semibold text-zinc-700 hover:border-[#004700]"
                        >
                          {copiedField === 'account' ? (
                            <Check aria-hidden="true" className="size-3.5 text-[#004700]" />
                          ) : (
                            <Copy aria-hidden="true" className="size-3.5" />
                          )}
                          {copiedField === 'account' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <p className="mt-1 text-[11px] text-zinc-500">
                        Amount: KSh {plan.totalKsh.toLocaleString('en-KE')}
                      </p>
                    </div>
                  </div>

                  <ol className="space-y-2 rounded-sm border border-zinc-200 bg-white p-4 text-xs leading-relaxed text-zinc-700">
                    <li>
                      <strong>1.</strong> Open <strong>M-Pesa</strong> →{' '}
                      <strong>Lipa na M-Pesa</strong> → <strong>Pay Bill</strong>.
                    </li>
                    <li>
                      <strong>2.</strong> Enter Business Number{' '}
                      <strong className="font-mono">{paybillConfig.paybillNumber}</strong> and
                      Account Number <strong className="font-mono">{accountReference}</strong>.
                    </li>
                    <li>
                      <strong>3.</strong> Enter Amount{' '}
                      <strong>KSh {plan.totalKsh.toLocaleString('en-KE')}</strong> and confirm with
                      your M-Pesa PIN.
                    </li>
                    <li>
                      <strong>4.</strong> Enter the M-Pesa SMS receipt code on the right to submit
                      for verification.
                    </li>
                  </ol>
                </>
              ) : (
                <>
                  <p className="text-sm leading-relaxed text-zinc-600">
                    Transfer <strong>KSh {plan.totalKsh.toLocaleString('en-KE')}</strong> via{' '}
                    <strong>Bank Transfer / PesaLink</strong> for{' '}
                    <strong>
                      {plan.label} ({formatBillingCycleLabel(billingCycle)})
                    </strong>
                    , include your account reference{' '}
                    <strong className="font-mono">{accountReference}</strong> in the transfer
                    narration, then record your bank reference code on the right.
                  </p>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-sm border border-zinc-200 bg-white p-3.5">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                        Bank &amp; Account Number
                      </p>
                      <p className="mt-1 text-xs font-bold text-zinc-900">{bankConfig.bankName}</p>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <code className="font-mono text-base font-black text-[#063D2D]">
                          {bankConfig.accountNumber}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopy(bankConfig.accountNumber!, 'bankAccount')}
                          className="inline-flex min-h-8 items-center gap-1 rounded-sm border border-zinc-300 px-2.5 text-[11px] font-semibold text-zinc-700 hover:border-[#004700]"
                        >
                          {copiedField === 'bankAccount' ? (
                            <Check aria-hidden="true" className="size-3.5 text-[#004700]" />
                          ) : (
                            <Copy aria-hidden="true" className="size-3.5" />
                          )}
                          {copiedField === 'bankAccount' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <p className="mt-1 text-[11px] text-zinc-500">
                        Account Name: {bankConfig.accountName}
                        {bankConfig.branchName ? ` · ${bankConfig.branchName}` : ''}
                      </p>
                    </div>

                    <div className="rounded-sm border border-zinc-200 bg-white p-3.5">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                        Transfer Narration / Reference
                      </p>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <code className="font-mono text-lg font-black text-[#063D2D]">
                          {accountReference}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopy(accountReference, 'account')}
                          className="inline-flex min-h-8 items-center gap-1 rounded-sm border border-zinc-300 px-2.5 text-[11px] font-semibold text-zinc-700 hover:border-[#004700]"
                        >
                          {copiedField === 'account' ? (
                            <Check aria-hidden="true" className="size-3.5 text-[#004700]" />
                          ) : (
                            <Copy aria-hidden="true" className="size-3.5" />
                          )}
                          {copiedField === 'account' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <p className="mt-1 text-[11px] text-zinc-500">
                        Amount: KSh {plan.totalKsh.toLocaleString('en-KE')}
                        {bankConfig.bankPaybill ? ` · Bank Paybill: ${bankConfig.bankPaybill}` : ''}
                      </p>
                    </div>
                  </div>

                  <ol className="space-y-2 rounded-sm border border-zinc-200 bg-white p-4 text-xs leading-relaxed text-zinc-700">
                    <li>
                      <strong>1.</strong> Open your Kenyan banking app or internet banking →{' '}
                      <strong>PesaLink / Local Transfer</strong>.
                    </li>
                    <li>
                      <strong>2.</strong> Select <strong>{bankConfig.bankName}</strong>, Account{' '}
                      <strong className="font-mono">{bankConfig.accountNumber}</strong> (
                      {bankConfig.accountName}).
                    </li>
                    <li>
                      <strong>3.</strong> Send{' '}
                      <strong>KSh {plan.totalKsh.toLocaleString('en-KE')}</strong> with narration{' '}
                      <strong className="font-mono">{accountReference}</strong>.
                    </li>
                    <li>
                      <strong>4.</strong> Enter the bank/PesaLink transaction reference on the right
                      for verification &amp; KRA eTIMS receipting.
                    </li>
                  </ol>
                </>
              )}
            </div>

            <form
              onSubmit={handleSubmitClaim}
              className="flex flex-col justify-between rounded-sm border border-zinc-200 bg-white p-4 sm:p-5"
            >
              <div className="space-y-4">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#004700]">
                  Confirm {formatPaymentChannelLabel(paymentChannel)} (KSh{' '}
                  {plan.totalKsh.toLocaleString('en-KE')})
                </p>

                <label className="block text-xs font-semibold text-zinc-800">
                  {paymentChannel === 'mpesa_paybill'
                    ? 'M-Pesa Transaction Code'
                    : 'Bank / PesaLink Transaction Reference'}
                  <input
                    type="text"
                    required
                    value={mpesaReceipt}
                    onChange={(event) => {
                      setMpesaReceipt(event.target.value.toUpperCase());
                      if (errorMessage) setErrorMessage('');
                    }}
                    placeholder={
                      paymentChannel === 'mpesa_paybill' ? 'e.g. SJ48K9M2P1' : 'e.g. PLK202612239841'
                    }
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    className="mt-1.5 h-11 w-full rounded-sm border border-zinc-300 bg-[#FCFBF7] px-3 font-mono text-base uppercase text-zinc-950 outline-none focus:border-[#004700] focus:ring-2 focus:ring-[#004700]/15 sm:text-sm"
                  />
                </label>

                <label className="block text-xs font-semibold text-zinc-800">
                  {paymentChannel === 'mpesa_paybill'
                    ? 'M-Pesa Phone Number Used'
                    : 'Sender Account Name or Phone Number'}
                  <input
                    type={paymentChannel === 'mpesa_paybill' ? 'tel' : 'text'}
                    required
                    value={payerPhone}
                    onChange={(event) => {
                      setPayerPhone(event.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    placeholder={
                      paymentChannel === 'mpesa_paybill'
                        ? '07XX XXX XXX'
                        : 'e.g. John Rutoh / 07XX XXX XXX'
                    }
                    inputMode={paymentChannel === 'mpesa_paybill' ? 'tel' : 'text'}
                    className="mt-1.5 h-11 w-full rounded-sm border border-zinc-300 bg-[#FCFBF7] px-3 text-base text-zinc-950 outline-none focus:border-[#004700] focus:ring-2 focus:ring-[#004700]/15 sm:text-sm"
                  />
                </label>

                {errorMessage && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-sm border-l-2 border-[#C2410C] bg-[#FFF4EE] p-3 text-xs text-zinc-800"
                  >
                    <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#C2410C]" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {successMessage && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex items-start gap-2 rounded-sm border-l-2 border-[#004700] bg-[#EAF1E6] p-3 text-xs text-zinc-800"
                  >
                    <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#004700]" />
                    <span>{successMessage}</span>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || isAlreadyFullyLifetime}
                className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-sm bg-[#063D2D] px-4 text-sm font-bold text-white transition-colors hover:bg-[#004700] disabled:opacity-60"
              >
                <ShieldCheck aria-hidden="true" className="size-4" />
                {isAlreadyFullyLifetime
                  ? 'Already Lifetime Licensed'
                  : submitting
                    ? 'Recording payment...'
                    : `Submit KSh ${plan.totalKsh.toLocaleString('en-KE')} ${formatBillingCycleLabel(billingCycle)}`}
              </button>
            </form>
          </div>
        )}
      </section>

      {/* Step 4: Transparent Payment & KRA eTIMS Receipt History */}
      <section className="rounded-md border border-zinc-200 bg-[#FCFBF7] p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Receipt aria-hidden="true" className="size-4 text-[#004700]" />
            <h3 className="text-base font-bold text-zinc-950">Payment &amp; Tax Receipt History</h3>
          </div>
          <span className="text-xs text-zinc-500">
            {claims.length} record{claims.length === 1 ? '' : 's'}
          </span>
        </div>

        {claims.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-[10px] font-bold uppercase tracking-[0.12em] text-zinc-500">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Workspaces</th>
                  <th className="py-2 pr-3">Plan &amp; Method</th>
                  <th className="py-2 pr-3">Reference</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">KRA eTIMS Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {claims.map((claim) => (
                  <tr key={claim.id} className="text-zinc-700">
                    <td className="py-2.5 pr-3 whitespace-nowrap">{formatDate(claim.submitted_at)}</td>
                    <td className="py-2.5 pr-3 font-medium text-zinc-900">
                      {formatClaimRoles(claim.selected_roles)}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <span className="font-semibold text-zinc-900">
                        {formatBillingCycleLabel(claim.billing_cycle)}
                      </span>
                      <span className="block text-[10px] text-zinc-500">
                        {formatPaymentChannelLabel(claim.payment_channel)}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-bold text-zinc-950">
                      {claim.mpesa_receipt}
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-semibold whitespace-nowrap">
                      KSh {claim.amount_ksh.toLocaleString('en-KE')}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          claim.status === 'verified'
                            ? 'bg-[#EAF1E6] text-[#004700]'
                            : claim.status === 'rejected'
                              ? 'bg-[#FFF4EE] text-[#C2410C]'
                              : 'bg-[#FFF1D0] text-[#805500]'
                        }`}
                      >
                        {claim.status === 'verified'
                          ? 'Verified'
                          : claim.status === 'rejected'
                            ? 'Rejected'
                            : 'Pending review'}
                      </span>
                    </td>
                    <td className="py-2.5 font-mono text-[11px] text-zinc-500">
                      {claim.kra_etims_invoice_no || 'Pending'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="rounded-sm border border-zinc-200 bg-white p-4 text-xs leading-relaxed text-zinc-600">
            No membership payments recorded yet. During your 7-day free trial (and Pre-Launch
            testing), all three workspaces remain unlocked with zero automatic charges.
          </p>
        )}
      </section>
    </div>
  );
}
