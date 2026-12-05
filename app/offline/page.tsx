'use client';

import Link from 'next/link';
import { RefreshCw, WifiOff } from 'lucide-react';
import BrandLogo from '@/components/brand/BrandLogo';

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#0A1410] px-4 py-12 text-center text-[#F0F5F2]">
      <div className="w-full max-w-md rounded-2xl border border-[#24372D] bg-[#111D18] p-7 shadow-2xl">
        <div className="mb-5 flex justify-center">
          <BrandLogo theme="dark" size={56} stacked showTagline />
        </div>
        <div className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-[#FBBF24]/30 bg-[#FBBF24]/10 px-3 py-1 text-[11px] font-bold text-[#FCD34D]">
          <WifiOff className="size-3.5" /> No connection
        </div>
        <h1 className="mt-3 text-2xl font-bold text-white">You&apos;re offline</h1>
        <p className="mt-3 text-sm leading-relaxed text-[#9AA9A0]">
          Olerai Ranchly needs an internet connection to sync your livestock records, veterinary bookings, and agro-vet orders safely with your account.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#34D399] px-5 text-sm font-bold text-[#07150F] transition-colors hover:bg-[#6EE7B7]"
          >
            <RefreshCw className="size-4" /> Try again
          </button>
          <Link
            href="/portal"
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[#2A4033] px-5 text-sm font-semibold text-[#C4D0C9] transition-colors hover:border-[#34D399] hover:text-white"
          >
            Open portal
          </Link>
        </div>
      </div>
    </main>
  );
}
