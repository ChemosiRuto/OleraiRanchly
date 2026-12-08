'use client';

import { type FormEvent, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Receipt,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import type { PaybillPublicConfig } from '@/lib/billing';

export type PaymentClaimRecord = {
  id: string;
  account_reference: string;
  paybill_number: string | null;
  mpesa_receipt: string;
  payer_phone: string;
  amount_ksh: number;
  period_days: number;
  status: 'pending_verification' | 'verified' | 'rejected';
  kra_etims_invoice_no: string | null;
  submitted_at: string;
  verified_at: string | null;
};

type BillingClientProps = {
  accountReference: string;
  paybillConfig: PaybillPublicConfig;
  initialClaims: PaymentClaimRecord[];
  planPriceKsh: number;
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

export default function BillingClient({
  accountReference,
  paybillConfig,
  initialClaims,
  planPriceKsh,
}: BillingClientProps) {
  const [claims, setClaims] = useState<PaymentClaimRecord[]>(initialClaims);
  const [copiedField, setCopiedField] = useState<'paybill' | 'account' | null>(null);
  const [mpesaReceipt, setMpesaReceipt] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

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
    setSubmitting(true);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      const response = await fetch('/api/billing/paybill-claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mpesaReceipt,
          payerPhone,
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        claim?: PaymentClaimRecord;
        error?: string;
      };

      if (!response.ok || !payload.claim) {
        setErrorMessage(
          payload.error || 'Could not submit your M-Pesa receipt. Please verify and try again.',
        );
        return;
      }

      setClaims((current) => [payload.claim!, ...current]);
      setMpesaReceipt('');
      setPayerPhone('');
      setSuccessMessage(
        `Receipt ${payload.claim.mpesa_receipt} recorded for verification. Your 30-day all-access membership unlocks automatically once confirmed.`,
      );
    } catch {
      setErrorMessage('Network error while recording your receipt. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-md border border-zinc-200 bg-[#FCFBF7] p-5 shadow-[0_14px_40px_rgba(6,61,45,0.06)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-[#EAF1E6] text-[#004700]">
              <Smartphone aria-hidden="true" className="size-5" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#004700]">
                Web Billing · Lipa na M-Pesa Paybill
              </p>
              <h2 className="text-xl font-bold text-zinc-950">
                {paybillConfig.isLive
                  ? 'Renew All-Access Membership (KSh 100 / month)'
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
                No payment is required during our Pre-Launch observation window.
              </p>
              <p className="mt-1">
                We are finalizing our official Sole Proprietor Safaricom M-Pesa Paybill &amp; KRA
                eTIMS onboarding. As soon as the Paybill shortcode is configured, this page will
                accept legitimate KSh {planPriceKsh}/month renewals with automated receipt tracking.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-sm border border-zinc-200 bg-white p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                  Your Reserved Paybill Account Reference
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
                  Every member gets a unique reference so Paybill renewals match cleanly to your
                  account.
                </p>
              </div>

              <div className="rounded-sm border border-zinc-200 bg-white p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                  Standard Plan (Once Live)
                </p>
                <p className="mt-2 font-mono text-lg font-bold text-zinc-950">
                  KSh {planPriceKsh} <span className="text-xs font-normal text-zinc-500">/ 30 days</span>
                </p>
                <p className="mt-1.5 text-xs text-zinc-500">
                  Unlocks Farmer, Veterinarian, and Agro-Vet workspaces across web and Android with
                  zero extra charges.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5 grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-zinc-600">
                Complete your KSh {planPriceKsh} monthly payment via <strong>M-Pesa Paybill</strong>{' '}
                below, then enter your M-Pesa confirmation code to link it to your account and KRA
                receipt ledger.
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
                  <p className="mt-1 text-[11px] text-zinc-500">Amount: KSh {planPriceKsh}</p>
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
                  <strong>3.</strong> Enter Amount <strong>KSh {planPriceKsh}</strong> and confirm
                  with your M-Pesa PIN.
                </li>
                <li>
                  <strong>4.</strong> Enter the M-Pesa SMS receipt code on the right to submit for
                  instant verification.
                </li>
              </ol>
            </div>

            <form
              onSubmit={handleSubmitClaim}
              className="flex flex-col justify-between rounded-sm border border-zinc-200 bg-white p-4 sm:p-5"
            >
              <div className="space-y-4">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#004700]">
                  Confirm M-Pesa Payment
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
                {submitting ? 'Recording receipt...' : 'Submit M-Pesa receipt'}
              </button>
            </form>
          </div>
        )}
      </section>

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
            <table className="w-full min-w-[520px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-[10px] font-bold uppercase tracking-[0.12em] text-zinc-500">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">M-Pesa Code</th>
                  <th className="py-2 pr-3">Account Ref</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">KRA eTIMS Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {claims.map((claim) => (
                  <tr key={claim.id} className="text-zinc-700">
                    <td className="py-2.5 pr-3 whitespace-nowrap">{formatDate(claim.submitted_at)}</td>
                    <td className="py-2.5 pr-3 font-mono font-bold text-zinc-950">
                      {claim.mpesa_receipt}
                    </td>
                    <td className="py-2.5 pr-3 font-mono">{claim.account_reference}</td>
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
