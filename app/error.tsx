'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('OleraiRanchly boundary caught error:', error?.digest || error?.message);
  }, [error]);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#0A1410] px-4 py-12 text-[#E7EFEA]">
      <section className="w-full max-w-md rounded-2xl border border-[#24372D] bg-[#111D18] p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full border border-[#FBBF24]/30 bg-[#FBBF24]/10 text-[#FCD34D]">
          <AlertTriangle aria-hidden="true" className="size-7" />
        </div>
        <h1 className="text-xl font-bold text-white">Something interrupted this page</h1>
        <p className="mt-2 text-xs leading-relaxed text-[#9AA9A0]">
          Your records are safely stored in your account. Tap retry to reload this view cleanly, or
          return to your member portal.
        </p>
        {error?.digest && (
          <p className="mt-3 font-mono text-[10px] text-[#718178]">Ref: {error.digest}</p>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#34D399] px-4 text-xs font-bold text-[#052E16] transition-colors hover:bg-[#6EE7B7]"
          >
            <RefreshCw aria-hidden="true" className="size-3.5" />
            Try again
          </button>
          <Link
            href="/portal"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#2A4033] px-4 text-xs font-semibold text-[#C4D0C9] transition-colors hover:border-[#34D399] hover:text-white"
          >
            <Home aria-hidden="true" className="size-3.5" />
            Member portal
          </Link>
        </div>
      </section>
    </main>
  );
}
