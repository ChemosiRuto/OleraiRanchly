'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Minus, Plus } from 'lucide-react';

const FAQ_ITEMS = [
  {
    q: 'What is included when I create an account today?',
    a: 'Every new account starts with a 7-day free trial across Farmer, Veterinarian, and Agro-Vet tools with no payment card required. After day 7, choose Monthly (KSh 100 for 1 workspace, KSh 150 for 2, KSh 200 for all 3), Annual Pass (KSh 1,000–2,000/yr with 2 months free), or a One-Time Lifetime License (KSh 2,500 for 1 workspace, KSh 3,500 for 2, KSh 4,500 for all 3 — pay once, own forever) via M-Pesa Paybill or Bank/PesaLink on our website.',
  },
  {
    q: 'Can one account switch between Farmer, Veterinarian, and Agro-Vet?',
    a: 'Yes. Many Kenyan agribusiness owners both rear livestock and operate an agro-vet shop or veterinary practice. One OleraiRanchly account lets you unlock 1, 2, or all 3 workspaces on the web and sign in on the Android app to access every active dashboard automatically.',
  },
  {
    q: 'How do payments work for subscriptions vs. supplies and vet visits?',
    a: 'OleraiRanchly never holds user money. Physical agro-vet supplies, marketplace livestock sales, and clinic or on-farm veterinary consultations settle directly between buyer and provider (for example via M-Pesa or cash). Digital workspace memberships are managed separately on our web billing page rather than purchased inside the Android app.',
  },
  {
    q: 'Does OleraiRanchly issue loans or livestock insurance?',
    a: 'No. OleraiRanchly is not a bank, CBK Digital Credit Provider (DCP), money lender, or IRA-licensed insurer. The Finance & Cover tab provides educational herd valuation, repayment calculators, and non-binding comparison guides only — no loans or insurance policies are issued inside the app.',
  },
  {
    q: 'How is my farm or clinical data protected, and can I delete my account?',
    a: 'Your herd records, milk logs, animal photos, clinical patients, and shop books are isolated to your authenticated Supabase account using Row Level Security. You can permanently delete your account and associated data anytime in Settings or via our web Account Deletion page.',
  },
] as const;

export default function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="faq"
      className="scroll-mt-20 border-b border-zinc-900/10 bg-white py-16 sm:py-20 lg:py-24"
      aria-labelledby="faq-heading"
    >
      <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:gap-16 lg:px-8">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#063D2D]">
            Common questions
          </p>
          <h2
            id="faq-heading"
            className="mt-2.5 text-3xl font-bold tracking-[-0.025em] leading-tight text-zinc-950 sm:text-4xl"
          >
            Straight answers before you sign up.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-zinc-600">
            Looking for full legal terms, data handling details, or account removal instructions?
          </p>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-[#063D2D]">
            <Link href="/privacy" className="underline decoration-[#063D2D]/30 underline-offset-4 hover:decoration-[#063D2D]">
              Privacy Policy
            </Link>
            <Link href="/terms" className="underline decoration-[#063D2D]/30 underline-offset-4 hover:decoration-[#063D2D]">
              Terms of Service
            </Link>
            <Link href="/account-deletion" className="underline decoration-[#063D2D]/30 underline-offset-4 hover:decoration-[#063D2D]">
              Account Deletion
            </Link>
          </div>
        </div>

        {/* Hairline-divided editorial accordion (zero card boxes) */}
        <div className="min-w-0 divide-y divide-zinc-900/10 border-y border-zinc-900/10">
          {FAQ_ITEMS.map((item, index) => {
            const isOpen = openIndex === index;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`faq-answer-${index}`}
                  onClick={() => setOpenIndex(isOpen ? null : index)}
                  className="flex w-full items-start justify-between gap-4 py-5 text-left transition-colors hover:text-[#063D2D]"
                >
                  <span className="text-sm font-bold leading-snug text-zinc-950 sm:text-base">
                    {item.q}
                  </span>
                  <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center text-[#063D2D]">
                    {isOpen ? (
                      <Minus aria-hidden="true" className="size-4" />
                    ) : (
                      <Plus aria-hidden="true" className="size-4" />
                    )}
                  </span>
                </button>
                {isOpen && (
                  <div id={`faq-answer-${index}`} className="pb-5 pr-8">
                    <p className="text-sm leading-relaxed text-zinc-600">{item.a}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
