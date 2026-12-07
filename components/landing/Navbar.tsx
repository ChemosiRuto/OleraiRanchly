'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Menu, X } from 'lucide-react';
import StartFreeTrigger from '@/components/auth/StartFreeTrigger';

const NAV_LINKS = [
  { label: 'Workspaces', href: '#workspaces' },
  { label: 'How it connects', href: '#ecosystem' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'FAQ', href: '#faq' },
] as const;

export default function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-zinc-900/10 bg-[#F7F6F1]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="Olerai Ranchly home"
          className="flex min-w-0 shrink-0 items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#063D2D]"
        >
          <Image
            src="/brand/navbar-logo.png"
            alt="Olerai Ranchly — Build to Grow, Be Your Own Boss"
            width={926}
            height={244}
            priority
            quality={100}
            className="h-8 w-auto max-w-[126px] object-contain min-[390px]:h-9 min-[390px]:max-w-[144px] sm:h-12 sm:max-w-[205px]"
          />
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-8 md:flex">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-zinc-700 transition-colors hover:text-[#063D2D]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          <Link
            href="/login"
            className="inline-flex h-9 items-center px-2 text-xs font-semibold text-zinc-800 transition-colors hover:text-[#063D2D] sm:h-10 sm:px-3.5 sm:text-sm"
          >
            Log in
          </Link>
          <StartFreeTrigger
            id="header-start-free"
            className="h-9 rounded-md bg-[#063D2D] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#08523D] sm:h-10 sm:px-5 sm:text-sm"
          >
            Start free
            <ArrowRight aria-hidden="true" className="ml-1.5 hidden size-3.5 sm:inline-block" />
          </StartFreeTrigger>
          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-primary-nav"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex size-9 items-center justify-center rounded-md border border-zinc-900/10 text-zinc-900 transition-colors hover:bg-zinc-900/5 md:hidden"
          >
            {mobileMenuOpen ? <X aria-hidden="true" className="size-5" /> : <Menu aria-hidden="true" className="size-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          id="mobile-primary-nav"
          aria-label="Mobile navigation"
          className="border-t border-zinc-900/10 bg-[#F7F6F1] px-4 py-3 shadow-lg md:hidden"
        >
          <div className="divide-y divide-zinc-900/10">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-11 items-center justify-between text-sm font-semibold text-zinc-900 transition-colors hover:text-[#063D2D]"
              >
                {item.label}
                <ArrowRight aria-hidden="true" className="size-4 text-zinc-400" />
              </a>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5 border-t border-zinc-900/10 pt-3">
            <Link
              href="/login"
              onClick={() => setMobileMenuOpen(false)}
              className="flex h-11 items-center justify-center rounded-md border border-zinc-300 bg-white text-sm font-semibold text-zinc-900 transition-colors hover:border-[#063D2D] hover:text-[#063D2D]"
            >
              Log in
            </Link>
            <Link
              href="/portal"
              onClick={() => setMobileMenuOpen(false)}
              className="flex h-11 items-center justify-center rounded-md bg-[#063D2D] text-sm font-semibold text-white transition-colors hover:bg-[#08523D]"
            >
              Member portal
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
