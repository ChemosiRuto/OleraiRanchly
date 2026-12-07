import Link from 'next/link';
import { redirect } from 'next/navigation';
import UpdatePasswordCard from '@/components/auth/UpdatePasswordCard';
import BrandLogo from '@/components/brand/BrandLogo';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { getVerifiedClaims } from '@/lib/supabase/session';

export const metadata = {
  title: 'Update password | Olerai Ranchly',
  description: 'Choose a new password for your Olerai Ranchly account.',
};

export const dynamic = 'force-dynamic';

export default async function UpdatePasswordPage() {
  if (!getSupabasePublicConfig()) redirect('/login?authError=configuration');

  const supabase = await createClient();
  if (!supabase) redirect('/login?authError=configuration');

  const { claims, error } = await getVerifiedClaims(supabase);
  if (error || !claims) redirect('/login?authError=recovery');

  return (
    <main className="flex min-h-dvh flex-col bg-[#F1F2EB] text-zinc-950">
      <header className="border-b border-zinc-200 bg-[#FCFBF7]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-10">
          <Link href="/" aria-label="Olerai Ranchly home" className="flex min-w-0 shrink-0 items-center">
            <BrandLogo theme="light" size={40} priority showTagline />
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-10 shrink-0 items-center rounded-sm border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 transition-colors hover:border-[#004700] hover:text-[#004700]"
          >
            Back to log in
          </Link>
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-7xl flex-1 items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
        <UpdatePasswordCard />
      </div>
    </main>
  );
}
