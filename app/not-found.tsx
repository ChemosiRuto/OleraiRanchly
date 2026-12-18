import Link from 'next/link';
import { ArrowLeft, Compass } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#0A1410] px-4 py-12 text-[#E7EFEA]">
      <section className="w-full max-w-md rounded-2xl border border-[#24372D] bg-[#111D18] p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full border border-[#34D399]/30 bg-[#34D399]/10 text-[#6EE7B7]">
          <Compass aria-hidden="true" className="size-7" />
        </div>
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#34D399]">404 · PAGE NOT FOUND</p>
        <h1 className="mt-2 text-2xl font-bold text-white">We could not find that page</h1>
        <p className="mt-2 text-xs leading-relaxed text-[#9AA9A0]">
          The link may have moved or expired. Return to your OleraiRanchly member portal to continue.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/portal"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#34D399] px-4 text-xs font-bold text-[#052E16] transition-colors hover:bg-[#6EE7B7]"
          >
            <ArrowLeft aria-hidden="true" className="size-3.5" />
            Back to portal
          </Link>
        </div>
      </section>
    </main>
  );
}
