import Link from 'next/link';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import UpdatePasswordCard from '@/components/auth/UpdatePasswordCard';
import BrandLogo from '@/components/brand/BrandLogo';
import { ANDROID_APP_COOKIE, isAndroidAppRequest } from '@/lib/appMode';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';

export const metadata = {
  title: 'Update password | OleraiRanchly',
  description: 'Choose a new password for your OleraiRanchly account.',
};

export const dynamic = 'force-dynamic';

export default async function UpdatePasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ source?: string | string[] }>;
}) {
  if (!getSupabasePublicConfig()) redirect('/login?authError=configuration');

  const [params, cookieStore, headerStore, supabase] = await Promise.all([
    searchParams,
    cookies(),
    headers(),
    createClient(),
  ]);

  if (!supabase) redirect('/login?authError=configuration');

  const { data: userData, error } = await supabase.auth.getUser();
  if (error || !userData.user) redirect('/login?authError=recovery');

  const isAndroidApp = isAndroidAppRequest({
    cookieValue: cookieStore.get(ANDROID_APP_COOKIE)?.value,
    sourceParam: params.source,
    requestedWith: headerStore.get('x-requested-with'),
    referer: headerStore.get('referer'),
    userAgent: headerStore.get('user-agent'),
  });
  const homeHref = isAndroidApp ? '/portal?source=android-app' : '/';
  const loginHref = isAndroidApp ? '/login?source=android-app' : '/login';

  return (
    <main className="flex min-h-dvh flex-col bg-[#F1F2EB] text-zinc-950">
      <header className="border-b border-zinc-200 bg-[#FCFBF7]">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-10">
          <Link href={homeHref} aria-label="OleraiRanchly home" className="flex min-w-0 shrink-0 items-center">
            <BrandLogo theme="light" size={40} priority showTagline />
          </Link>
          <Link
            href={loginHref}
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
