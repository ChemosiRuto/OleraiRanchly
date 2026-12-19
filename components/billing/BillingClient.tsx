'use client';

import { type FormEvent, useState } from 'react';
import {
  AlertCircle,
  Beef,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Receipt,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Stethoscope,
} from 'lucide-react';
import {
  ALL_DASHBOARD_ROLES,
  BASE_DASHBOARD_PRICE_KSH,
  EXTRA_DASHBOARD_PRICE_KSH,
  describeSelectedPlan,
  formatDashboardRoleLabel,
  normalizeDashboardRoles,
  type PaybillPublicConfig,
} from '@/lib/billing';
import type { DashboardRole } from '@/lib/dashboardAccess';

export type PaymentClaimRecord = {
  id: string;
  account_reference: string;
  paybill_number: string | null;
  selected_roles?: string[] | null;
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
  accessUntil?: string;
};

type BillingClientProps = {
  accountReference: string;
  paybillConfig: PaybillPublicConfig;
  initialClaims: PaymentClaimRecord[];
  roleAccess: RoleAccessSummary[];
  initialSelectedRoles: DashboardRole[];
};

const WORKSPACE_META: Record<
  DashboardRole,
  {
    title: string;
    subtitle: string;
    icon: typeof Beef;
    accent: string;
    surface: string;
  }
> = {
  farmer: {
    title: 'Farmer Dashboard',
    subtitle: 'Herd register, daily AM/PM milk yields, treatments, vet bookings & marketplace.',
    icon: Beef,
    accent: 'text-[#004700]',
    surface: 'bg-[#EAF1E6]',
  },
  veterinarian: {
    title: 'Veterinarian Dashboard',
    subtitle: 'Clinical patient records, withdrawal timelines, county slots & booking queue.',
    icon: Stethoscope,
    accent: 'text-[#A9462D]',
    surface: 'bg-[#F8EAE4]',
  },
  'agro-chemist': {
    title: 'Agro-Vet Dashboard',
    subtitle: 'Online farmer storefront, counter POS sales, expiry stock & supplier ledger.',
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
  initialClaims,
  roleAccess,
  initialSelectedRoles,
}: BillingClientProps) {
  const [selectedRoles, setSelectedRoles] = useState<DashboardRole[]>(() => {
    const clean = normalizeDashboardRoles(initialSelectedRoles);
    return clean.length > 0 ? clean : ['farmer'];
  });
  const [claims, setClaims] = useState<PaymentClaimRecord[]>(initialClaims);
  const [copiedField, setCopiedField] = useState<'paybill' | 'account' | null>(null);
  const [mpesaReceipt, setMpesaReceipt] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const accessByRole = new Map(roleAccess.map((entry) => [entry.role, entry]));
  const plan = describeSelectedPlan(selectedRoles);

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

  const handleCopy = async (value: string, field: 'paybill' | 'account') => {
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
          payload?.error || 'Could not submit your M-Pesa receipt. Please verify and try again.',
        );
        return;
      }

      setClaims((current) => [payload.claim!, ...current]);
      setMpesaReceipt('');
      setPayerPhone('');
      setSuccessMessage(
        `Receipt ${payload.claim.mpesa_receipt} recorded for ${plan.label} (KSh ${plan.totalKsh}). Once verified, those workspace(s) unlock immediately on web and when you sign into the Android app.`,
      );
    } catch {
      setErrorMessage('Network error while recording your receipt. Please try again.');
    } finally {
      window.clearTimeout(timeoutId);
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Step 1: Interactive Tiered Workspace Selector (KSh 100 base + KSh 50 per extra workspace = KSh 200 max) */}
      <section className="rounded-md border border-zinc-200 bg-[#FCFBF7] p-5 shadow-[0_14px_40px_rgba(6,61,45,0.06)] sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-zinc-200 pb-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#004700]">
              Step 1 · Choose Your Dashboard Plan
            </p>
            <h2 className="mt-1 text-xl font-bold text-zinc-950">
              Select the workspace(s) you want on your account
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-600 sm:text-sm">
              Start with any <strong>1 dashboard at KSh {BASE_DASHBOARD_PRICE_KSH}/month</strong>,
              then add extra dashboards for just <strong>+KSh {EXTRA_DASHBOARD_PRICE_KSH}/month each</strong>{' '}
              (<strong>KSh 150</strong> for 2 dashboards · <strong>KSh 200/month</strong> for all 3).
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedRoles(['farmer'])}
              className={`rounded-sm border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                plan.count === 1
                  ? 'border-[#063D2D] bg-[#063D2D] text-white'
                  : 'border-zinc-300 bg-white text-zinc-700 hover:border-[#063D2D]'
              }`}
            >
              1 Role · KSh 100
            </button>
            <button
              type="button"
              onClick={() => setSelectedRoles(['farmer', 'agro-chemist'])}
              className={`rounded-sm border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                plan.count === 2
                  ? 'border-[#063D2D] bg-[#063D2D] text-white'
                  : 'border-zinc-300 bg-white text-zinc-700 hover:border-[#063D2D]'
              }`}
            >
              2 Roles · KSh 150
            </button>
            <button
              type="button"
              onClick={() => setSelectedRoles([...ALL_DASHBOARD_ROLES])}
              className={`rounded-sm border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                plan.count === 3
                  ? 'border-[#063D2D] bg-[#063D2D] text-white'
                  : 'border-zinc-300 bg-white text-zinc-700 hover:border-[#063D2D]'
              }`}
            >
              All 3 · KSh 200
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {ALL_DASHBOARD_ROLES.map((role) => {
            const meta = WORKSPACE_META[role];
            const Icon = meta.icon;
            const isSelected = selectedRoles.includes(role);
            const access = accessByRole.get(role);
            const statusText =
              access?.allowed && access.reason === 'free'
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
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        access?.allowed && (access.reason === 'paid' || access.reason === 'free')
                          ? 'bg-[#EAF1E6] text-[#004700]'
                          : access?.allowed
                            ? 'bg-[#FFF1D0] text-[#805500]'
                            : 'bg-zinc-100 text-zinc-500'
                      }`}
                    >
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
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-sm bg-[#063D2D] px-4 py-3.5 text-white">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#F3C96A]">
              Selected Monthly Plan · {plan.breakdown}
            </p>
            <p className="mt-0.5 text-sm font-bold text-white">{plan.label}</p>
          </div>
          <div className="text-left sm:text-right">
            <p className="font-mono text-2xl font-black text-[#F3C96A]">
              KSh {plan.totalKsh}
              <span className="ml-1 text-xs font-medium text-emerald-100/80">/ 30 days</span>
            </p>
            <p className="text-[11px] text-emerald-100/75">
              Works on Web &amp; Android app automatically
            </p>
          </div>
        </div>
      </section>

      {/* Step 2: M-Pesa Paybill Web Checkout */}
      <section className="rounded-md border border-zinc-200 bg-[#FCFBF7] p-5 shadow-[0_14px_40px_rgba(6,61,45,0.06)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-[#EAF1E6] text-[#004700]">
              <Smartphone aria-hidden="true" className="size-5" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#004700]">
                Step 2 · Lipa na M-Pesa Paybill (Web Only)
              </p>
              <h2 className="text-xl font-bold text-zinc-950">
                {paybillConfig.isLive
                  ? `Pay KSh ${plan.totalKsh} for ${plan.label}`
                  : 'Pre-Launch Mode — Official M-Pesa Paybill Setup in Progress'}
              </h2>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
              paybillConfig.isLive
                ? 'bg-[#EAF1E6] text-[#004700]'
                : 'bg-[#FFF1D0] text-[#805500]'
            }`}
          >
            {paybillConfig.isLive ? (
              <>
                <CheckCircle2 aria-hidden="true" className="size-3.5" /> Paybill Active
              </>
            ) : (
              <>
                <Clock aria-hidden="true" className="size-3.5" /> Pre-Launch Testing
              </>
            )}
          </span>
        </div>

        {!paybillConfig.isLive ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-sm border-l-2 border-[#E49B0F] bg-[#FFF9EA] p-4 text-sm leading-relaxed text-zinc-700">
              <p className="font-bold text-zinc-950">
                No payment is required during our Pre-Launch observation phase.
              </p>
              <p className="mt-1">
                We are finalizing our Sole Proprietor Safaricom M-Pesa Paybill &amp; KRA eTIMS
                registration. Once live, paying <strong>KSh {plan.totalKsh}</strong> here for{' '}
                <strong>{plan.label}</strong> unlocks those exact dashboards when you log into the
                OleraiRanchly Android app or web browser.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-sm border border-zinc-200 bg-white p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                  Your Unique Paybill Account Number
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
                  Use this reference when paying via M-Pesa Paybill so your dashboards unlock
                  automatically.
                </p>
              </div>

              <div className="rounded-sm border border-zinc-200 bg-white p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                  Selected Plan Total (Once Live)
                </p>
                <p className="mt-2 font-mono text-lg font-bold text-zinc-950">
                  KSh {plan.totalKsh}{' '}
                  <span className="text-xs font-normal text-zinc-500">/ 30 days</span>
                </p>
                <p className="mt-1.5 text-xs text-zinc-500">{plan.label}</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5 grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-zinc-600">
                Pay <strong>KSh {plan.totalKsh}</strong> via <strong>M-Pesa Paybill</strong> for{' '}
                <strong>{plan.label}</strong>, then enter your M-Pesa confirmation code to record
                your receipt and unlock your workspace(s) on web &amp; Android.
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
                  <p className="mt-1 text-[11px] text-zinc-500">Amount: KSh {plan.totalKsh}</p>
                </div>
              </div>

              <ol className="space-y-2 rounded-sm border border-zinc-200 bg-white p-4 text-xs leading-relaxed text-zinc-700">
                <li>
                  <strong>1.</strong> Open <strong>M-Pesa</strong> → <strong>Lipa na M-Pesa</strong>{' '}
                  → <strong>Pay Bill</strong>.
                </li>
                <li>
                  <strong>2.</strong> Enter Business Number{' '}
                  <strong className="font-mono">{paybillConfig.paybillNumber}</strong> and Account
                  Number <strong className="font-mono">{accountReference}</strong>.
                </li>
                <li>
                  <strong>3.</strong> Enter Amount <strong>KSh {plan.totalKsh}</strong> and confirm
                  with your M-Pesa PIN.
                </li>
                <li>
                  <strong>4.</strong> Enter the M-Pesa SMS receipt code on the right to submit for
                  verification.
                </li>
              </ol>
            </div>

            <form
              onSubmit={handleSubmitClaim}
              className="flex flex-col justify-between rounded-sm border border-zinc-200 bg-white p-4 sm:p-5"
            >
              <div className="space-y-4">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#004700]">
                  Confirm M-Pesa Payment (KSh {plan.totalKsh})
                </p>

                <label className="block text-xs font-semibold text-zinc-800">
                  M-Pesa Transaction Code
                  <input
                    type="text"
                    required
                    value={mpesaReceipt}
                    onChange={(event) => {
                      setMpesaReceipt(event.target.value.toUpperCase());
                      if (errorMessage) setErrorMessage('');
                    }}
                    placeholder="e.g. SJ48K9M2P1"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    className="mt-1.5 h-11 w-full rounded-sm border border-zinc-300 bg-[#FCFBF7] px-3 font-mono text-base uppercase text-zinc-950 outline-none focus:border-[#004700] focus:ring-2 focus:ring-[#004700]/15 sm:text-sm"
                  />
                </label>

                <label className="block text-xs font-semibold text-zinc-800">
                  M-Pesa Phone Number Used
                  <input
                    type="tel"
                    required
                    value={payerPhone}
                    onChange={(event) => {
                      setPayerPhone(event.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    placeholder="07XX XXX XXX"
                    inputMode="tel"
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
                disabled={submitting}
                className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-sm bg-[#063D2D] px-4 text-sm font-bold text-white transition-colors hover:bg-[#004700] disabled:opacity-60"
              >
                <ShieldCheck aria-hidden="true" className="size-4" />
                {submitting
                  ? 'Recording receipt...'
                  : `Submit KSh ${plan.totalKsh} receipt`}
              </button>
            </form>
          </div>
        )}
      </section>

      {/* Step 3: Transparent Payment & KRA eTIMS Receipt History */}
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
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-[10px] font-bold uppercase tracking-[0.12em] text-zinc-500">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Workspaces</th>
                  <th className="py-2 pr-3">M-Pesa Code</th>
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
                    <td className="py-2.5 pr-3 font-mono font-bold text-zinc-950">
                      {claim.mpesa_receipt}
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-semibold">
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
