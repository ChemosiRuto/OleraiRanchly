import Link from 'next/link';
import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import BrandLogo from '@/components/brand/BrandLogo';
import { ANDROID_APP_COOKIE, isAndroidAppRequest } from '@/lib/appMode';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Privacy Policy | OleraiRanchly',
  description: 'How OleraiRanchly collects, uses, protects, and deletes personal and farm data under the Kenya Data Protection Act (2019) and Google Play User Data Policy.',
};

export default async function PrivacyPolicyPage({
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
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#34D399]/30 bg-[#34D399]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#6EE7B7]">
              <ShieldCheck className="size-3.5" /> Kenya DPA (2019) &amp; Play Compliant
            </span>
          </div>
        </div>

        <header className="mb-8">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#34D399]">LEGAL / PRIVACY</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">Privacy Policy</h1>
          <p className="mt-2 text-sm text-[#9AA9A0]">Effective date: December 2026 · Applies to OleraiRanchly Web &amp; Android App</p>
        </header>

        <div className="space-y-7 text-sm leading-relaxed text-[#C4D0C9]">
          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">1. Who We Are</h2>
            <p>
              OleraiRanchly provides digital livestock management, veterinary practice management, and agro-vet
              business operations tools for farmers, veterinarians, and agro-veterinary shops in Kenya. This Privacy
              Policy explains what personal data we collect, why we collect it, how we protect it, and your rights
              under the <strong>Kenya Data Protection Act, 2019</strong> and Google Play&apos;s User Data Policy.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">2. Information We Collect</h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li><strong>Account &amp; Profile Data:</strong> Full name, email address, phone number, county/location, farm or practice name, and optional profile photo.</li>
              <li><strong>Role &amp; Business Records:</strong> Livestock identity, milk yields, medicine records, veterinary patient charts/consultations, appointment bookings, agro-vet inventory, POS sales, supplier records, and KRA PIN/license numbers you choose to record.</li>
              <li><strong>User-Generated Content (UGC):</strong> Marketplace listings, forum posts, replies, community events, guides, and content reports or block lists you submit.</li>
              <li><strong>Uploaded Photos:</strong> Photos you explicitly choose from your device camera or gallery (for example animal photos, product photos, or profile avatars). We never access your photo gallery in the background or read your device contacts.</li>
              <li><strong>Approximate Location (Optional Weather Lookup):</strong> When you view local farm weather, OleraiRanchly uses your network IP region by default. Only if you explicitly tap the GPS weather refresh control does the app request coarse device location, rounded to approximately 1 km precision, solely to fetch your local weather forecast and area label. We do not track background location or store continuous GPS history.</li>
              <li><strong>Account Entitlement Metadata:</strong> Workspace access status and trial/membership validity windows associated with your account. The Android app does not collect payment card details or process in-app digital purchases.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">3. How We Use Your Data</h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Authenticate your account securely and provide your selected Farmer, Veterinarian, or Agro-Vet dashboard.</li>
              <li>Sync your herd, clinical, marketplace, booking, and shop records across your devices via Supabase.</li>
              <li>Send optional weekly farm summary emails when explicitly enabled by you in Settings.</li>
              <li>Process content safety reports, enforce user blocks, prevent abuse, and meet legal obligations.</li>
              <li>We <strong>do not sell</strong> your personal data to third-party data brokers or advertisers.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">4. Service Providers &amp; Cross-Border Storage</h2>
            <p>
              OleraiRanchly uses encrypted HTTPS/TLS in transit and relies on trusted infrastructure processors:
              <strong> Supabase</strong> (authentication, PostgreSQL database with Row-Level Security, and private
              file storage), <strong>Vercel</strong> (application hosting and edge security), <strong>Google Play</strong>{' '}
              (Android app distribution), <strong>Open-Meteo</strong>, <strong>BigDataCloud</strong>, and{' '}
              <strong>OpenStreetMap Nominatim</strong> (local weather forecast and approximate area-name lookup using
              rounded ~1 km coordinates when weather is requested),{isAndroidApp ? ' ' : (
                <>
                  {' '}<strong>Safaricom M-Pesa Paybill</strong> (for web-managed subscriptions paid strictly outside the
                  Android app),{' '}
                </>
              )}and <strong>Resend</strong> (optional weekly report emails when enabled). Data may be processed in secure
              cloud data centers outside Kenya with appropriate contractual and technical safeguards.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">5. Data Retention</h2>
            <p>
              We retain your account and workspace records only for as long as your account remains active or as needed
              to provide our services. Where Kenyan statutory tax, accounting, or fraud-prevention laws require limited
              retention of transaction or deletion audit records, only the minimum required metadata is kept.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">6. Your Rights &amp; Account Deletion</h2>
            <p>
              You have the right to access, export, correct, or permanently delete your account and associated data at
              any time:
            </p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li><strong>In-App Deletion:</strong> Open <em>Settings</em> in any dashboard (<em>Privacy &amp; data → Delete account</em> in Farmer, <em>Account security &amp; workspace data → Delete</em> in Veterinarian, or <em>Privacy, Legal &amp; Account Deletion → Delete Account &amp; Data</em> in Agro-Vet) or tap <em>Delete Account &amp; Data</em> in the dashboard footer.</li>
              <li><strong>Web Deletion Portal:</strong> Request deletion anytime at{' '}
                <Link href="/account-deletion" className="font-semibold text-[#6EE7B7] underline underline-offset-4 hover:text-white">
                  /account-deletion
                </Link>{' '}
                without needing the Android app installed.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold text-white">7. Children&apos;s Privacy</h2>
            <p>
              OleraiRanchly is designed for adult agricultural operators, licensed veterinary practitioners, and
              agro-veterinary businesses (18+) and is not directed to children under 13.
            </p>
          </section>

          <section className="space-y-2 rounded-lg border border-[#24372D] bg-[#111D18] p-4">
            <h2 className="text-base font-bold text-white">8. Contact &amp; Data Protection Inquiries</h2>
            <p className="text-xs text-[#9AA9A0]">
              For privacy questions, ODPC data-subject requests, or security disclosures, contact us at{' '}
              <a href="mailto:privacy@olerairanchly.co.ke" className="font-semibold text-[#6EE7B7] underline">
                privacy@olerairanchly.co.ke
              </a>.
            </p>
          </section>
        </div>

        <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-[#1F3429] pt-6 text-xs text-[#718178]">
          <span>© 2026 OleraiRanchly</span>
          <div className="flex flex-wrap gap-4">
            <Link href="/terms" className="hover:text-[#6EE7B7]">Terms of Service</Link>
            <Link href="/account-deletion" className="hover:text-[#6EE7B7]">Delete Account</Link>
            <Link href="/portal" className="hover:text-[#6EE7B7]">Member Portal</Link>
          </div>
        </footer>
      </div>
    </main>
  );
}
