import Link from 'next/link';
import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { ArrowLeft, FileCheck2 } from 'lucide-react';
import BrandLogo from '@/components/brand/BrandLogo';
import { ANDROID_APP_COOKIE, isAndroidAppRequest } from '@/lib/appMode';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Terms of Service | OleraiRanchly',
  description: 'Terms governing OleraiRanchly accounts, web-managed memberships, physical marketplace & veterinary bookings, UGC safety rules, and regulatory disclaimers.',
};

export default async function TermsOfServicePage({
  searchParams,
}: {
  searchParams: Promise<{ source?: string | string[] }>;
}) {
  const [params, cookieStore, headerStore] = await Promise.all([
    searchParams,
    cookies(),
    headers(),
  ]);
  const isAndroidApp = isAndroidAppRequest({
    cookieValue: cookieStore.get(ANDROID_APP_COOKIE)?.value,
    sourceParam: params.source,
    requestedWith: headerStore.get('x-requested-with'),
    referer: headerStore.get('referer'),
    userAgent: headerStore.get('user-agent'),
  });
  const homeHref = isAndroidApp ? '/portal' : '/';

  return (
    <main className="min-h-dvh bg-[#0A1410] text-[#E7EFEA]">
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[#1F3429] pb-5">
          <Link href={homeHref} aria-label="OleraiRanchly home" className="inline-flex items-center">
            <BrandLogo theme="dark" size={40} compact showTagline />
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={homeHref}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6EE7B7] hover:text-white"
            >
              <ArrowLeft className="size-3.5" /> {isAndroidApp ? 'Back to portal' : 'Home'}
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F3C96A]/30 bg-[#F3C96A]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#F3C96A]">
              <FileCheck2 className="size-3.5" /> Terms &amp; Acceptable Use
            </span>
          </div>
        </div>

        <header className="mb-8">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#34D399]">LEGAL / TERMS</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">Terms of Service</h1>
          <p className="mt-2 text-sm text-[#9AA9A0]">Effective date: December 2026 · Applies to OleraiRanchly Web &amp; Android App</p>
        </header>

        <div className="space-y-7 text-sm leading-relaxed text-[#C4D0C9]">
          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">1. Acceptance of Terms</h2>
            <p>
              By creating an account or using OleraiRanchly on the web or Android, you agree to these Terms of Service
              and our{' '}
              <Link href="/privacy" className="font-semibold text-[#6EE7B7] underline underline-offset-4 hover:text-white">
                Privacy Policy
              </Link>. You must be at least 18 years old and authorized to act for your farm, veterinary practice, or
              agro-veterinary business.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">
              {isAndroidApp ? '2. Account Access & Workspaces' : '2. Workspace Free Trial & Web-Managed Membership'}
            </h2>
            {isAndroidApp ? (
              <ul className="list-disc space-y-1.5 pl-5">
                <li><strong>Existing Account Companion App:</strong> This Android app provides signed-in access to your enabled Farmer, Veterinarian, and Agro-Vet workspaces.</li>
                <li><strong>No In-App Digital Purchases:</strong> Digital workspace memberships and account registrations are not purchased or processed inside this Android app.</li>
              </ul>
            ) : (
              <ul className="list-disc space-y-1.5 pl-5">
                <li><strong>7-Day Free Trial:</strong> New accounts created on our website receive a 7-day free trial with full access across Farmer, Veterinarian, and Agro-Vet dashboards. No payment card is collected at signup and there is no automatic charge when day 7 ends.</li>
                <li><strong>Flexible Tiered Pricing (Monthly, Annual, or One-Time Lifetime):</strong> Choose <strong>Monthly</strong> (KSh 100 for 1 dashboard, KSh 150 for 2, KSh 200 for all 3), <strong>Annual Pass</strong> (KSh 1,000 for 1, KSh 1,500 for 2, KSh 2,000 for all 3 — 2 months free), or a <strong>One-Time Lifetime Founding License</strong> (KSh 2,500 for 1 dashboard, KSh 3,500 for 2, KSh 4,500 for all 3, with +KSh 1,000 per newly added Lifetime workspace when upgrading).</li>
                <li><strong>Web-Managed Billing &amp; Login-Only Companion Android App:</strong> Digital workspace memberships and one-time licenses are selected, paid (via M-Pesa Paybill or Direct Bank/PesaLink transfer), and managed exclusively on the OleraiRanchly website outside the Android app. The Android app published on Google Play operates strictly as a login-only consumption companion app with no in-app registration or digital purchases; existing members simply sign in to access their active workspace(s).</li>
              </ul>
            )}
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">3. Physical Goods &amp; Offline Services (Direct Settlement)</h2>
            <p>
              Transactions for <strong>physical goods</strong> (livestock, feed, supplements, farm equipment, and
              agro-vet products ordered for delivery or pickup) and <strong>real-world offline services</strong>
              (on-farm or clinic veterinary visits) occur directly between farmers, sellers, veterinarians, and
              agro-vets. These physical goods and offline services settle directly outside the app (for
              example via Cash on Delivery, direct M-Pesa, or bank transfer as agreed by the parties). OleraiRanchly
              is a technology platform and is not a party to buyer-seller or clinician-client contracts.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">4. Veterinary, Agro-Vet &amp; Financial Disclaimers</h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li><strong>Veterinary &amp; Prescription Compliance:</strong> Veterinarians must hold valid Kenya Veterinary Board (KVB) credentials, and agro-vets must comply with Veterinary Medicines Directorate (VMD) and Pest Control Products Board (PCPB) regulations, including prescription verification for restricted veterinary drugs. Software records do not replace professional clinical judgment.</li>
              <li><strong>Finance &amp; Livestock Cover Educational Preview:</strong> Calculators, indicative loan rates, and livestock insurance schedules shown in the Farmer dashboard are <strong>educational planning estimates only</strong>. OleraiRanchly is <strong>not</strong> a bank, Digital Credit Provider (DCP), lender, or licensed insurance underwriter/broker.</li>
              <li><strong>Tax &amp; KRA eTIMS:</strong> Agro-Vet POS and accounting ledgers assist your internal bookkeeping; you remain solely responsible for statutory tax filings and KRA eTIMS compliance.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">5. User-Generated Content (UGC) &amp; Moderation</h2>
            <p>
              You are responsible for all content you publish in the Community Forum and Marketplace. We enforce a
              <strong> zero-tolerance policy</strong> against fraud, counterfeit or illegal veterinary drugs, harassment,
              hate speech, spam, or deceptive listings. Users may report any post, reply, or listing and block other
              users directly in the app. OleraiRanchly reviews reported content and may remove offending content or
              suspend accounts without prior notice.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">6. Account Termination &amp; Data Deletion</h2>
            <p>
              You may delete your account and associated workspace data at any time from Settings inside the app or via{' '}
              <Link href="/account-deletion" className="font-semibold text-[#6EE7B7] underline underline-offset-4 hover:text-white">
                /account-deletion
              </Link>.
            </p>
          </section>

          <section className="space-y-2 rounded-lg border border-[#24372D] bg-[#111D18] p-4">
            <h2 className="text-base font-bold text-white">7. Governing Law &amp; Contact</h2>
            <p className="text-xs text-[#9AA9A0]">
              These Terms are governed by the laws of the Republic of Kenya. Questions or dispute notices may be sent
              to{' '}
              <a href="mailto:support@olerairanchly.co.ke" className="font-semibold text-[#6EE7B7] underline">
                support@olerairanchly.co.ke
              </a>.
            </p>
          </section>
        </div>

        <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-[#1F3429] pt-6 text-xs text-[#718178]">
          <span>© 2026 OleraiRanchly</span>
          <div className="flex flex-wrap gap-4">
            <Link href="/privacy" className="hover:text-[#6EE7B7]">Privacy Policy</Link>
            <Link href="/account-deletion" className="hover:text-[#6EE7B7]">Delete Account</Link>
            <Link href="/portal" className="hover:text-[#6EE7B7]">Member Portal</Link>
          </div>
        </footer>
      </div>
    </main>
  );
}
