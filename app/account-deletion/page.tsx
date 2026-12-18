import Link from 'next/link';
import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { ArrowLeft, Trash2 } from 'lucide-react';
import BrandLogo from '@/components/brand/BrandLogo';
import { ANDROID_APP_COOKIE, isAndroidAppRequest } from '@/lib/appMode';
import { createClient } from '@/lib/supabase/server';
import AccountDeletionClient from '@/components/account/AccountDeletionClient';

export const metadata: Metadata = {
  title: 'Delete Account & Data | OleraiRanchly',
  description: 'Request permanent deletion of your OleraiRanchly account and associated personal, farm, clinical, and shop data.',
};

export const dynamic = 'force-dynamic';

export default async function AccountDeletionPage({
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

  let signedInEmail: string | null = null;
  try {
    const supabase = await createClient();
    if (supabase) {
      const { data } = await supabase.auth.getUser();
      signedInEmail = data.user?.email ?? null;
    }
  } catch {
    signedInEmail = null;
  }

  return (
    <main className="min-h-dvh bg-[#0A1410] text-[#E7EFEA]">
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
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
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FB7185]/30 bg-[#FB7185]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#FDA4AF]">
              <Trash2 className="size-3.5" /> Account &amp; Data Deletion
            </span>
          </div>
        </div>

        <header className="mb-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#34D399]">USER DATA RIGHTS</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">Delete your OleraiRanchly account</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#9AA9A0]">
            You can permanently delete your OleraiRanchly account and associated data directly here or from{' '}
            <strong>Settings</strong> (or the footer <strong>Delete Account &amp; Data</strong> link) in any workspace.
          </p>
        </header>

        <div className="mb-6 rounded-xl border border-[#24372D] bg-[#111D18] p-4 text-xs leading-relaxed text-[#C4D0C9]">
          <p className="font-bold text-white">What gets deleted immediately:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Account profile, settings, and presence records across Farmer, Veterinarian, and Agro-Vet workspaces.</li>
            <li>Livestock records, milk/medicine logs, uploaded animal photos, and weekly reports.</li>
            <li>Veterinary patients, consultations, booking slots, appointments, and clinical surveillance logs.</li>
            <li>Agro-Vet inventory, POS sales, debt ledgers, online orders, marketplace listings, and community posts.</li>
          </ul>
          <p className="mt-3 text-[11px] text-[#829189]">
            <strong>Statutory retention note:</strong> Minimal deletion-request timestamps or legally mandated tax/fraud
            compliance records may be retained only where required by Kenyan law.{!isAndroidApp && (
              <> Any active web-managed membership should also be cancelled on the web billing page to stop future renewals.</>
            )}
          </p>
        </div>

        <AccountDeletionClient signedInEmail={signedInEmail} isAndroidApp={isAndroidApp} />

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#1F3429] pt-6 text-xs text-[#718178]">
          <span>© 2026 OleraiRanchly</span>
          <div className="flex flex-wrap gap-4">
            <Link href="/privacy" className="hover:text-[#6EE7B7]">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-[#6EE7B7]">Terms of Service</Link>
          </div>
        </footer>
      </div>
    </main>
  );
}
