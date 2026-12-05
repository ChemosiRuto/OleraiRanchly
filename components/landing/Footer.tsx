import Link from 'next/link';
import BrandLogo from '@/components/brand/BrandLogo';

const FOOTER_GROUPS = [
  {
    heading: 'Platform',
    links: [
      { label: 'Workspaces', href: '#workspaces' },
      { label: 'How it connects', href: '#ecosystem' },
      { label: 'Pricing', href: '#pricing' },
      { label: 'FAQ', href: '#faq' },
    ],
  },
  {
    heading: 'Workspaces',
    links: [
      { label: 'Farmer dashboard', href: '/dashboard/farmer' },
      { label: 'Veterinarian dashboard', href: '/dashboard/veterinarian' },
      { label: 'Agro-Vet dashboard', href: '/dashboard/agro-chemist' },
      { label: 'Member portal', href: '/portal' },
    ],
  },
  {
    heading: 'Account',
    links: [
      { label: 'Log in', href: '/login' },
      { label: 'Create account', href: '#header-start-free' },
      { label: 'Update password', href: '/account/update-password' },
    ],
  },
  {
    heading: 'Legal & Safety',
    links: [
      { label: 'Privacy Policy', href: '/privacy' },
      { label: 'Terms of Service', href: '/terms' },
      { label: 'Data Protection (Kenya DPA)', href: '/privacy' },
      { label: 'Delete Account & Data', href: '/account-deletion' },
    ],
  },
] as const;

export default function Footer() {
  return (
    <footer className="bg-[#04241B] text-emerald-50/80">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-6 lg:gap-12 lg:px-8">
        <div className="md:col-span-2">
          <Link href="/" aria-label="Olerai Ranchly home" className="inline-flex items-center">
            <BrandLogo theme="dark" size={48} showTagline />
          </Link>
          <p className="mt-4 max-w-xs text-xs leading-relaxed text-emerald-100/70 sm:text-sm">
            Connected livestock record-keeping, veterinary bookings, and agro-vet operations
            built for Kenyan farms, clinics, and shops.
          </p>
        </div>

        {FOOTER_GROUPS.map((group) => (
          <div key={group.heading}>
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-white">
              {group.heading}
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {group.links.map((item) => (
                <li key={item.label}>
                  {item.href.startsWith('/') ? (
                    <Link
                      href={item.href}
                      className="text-emerald-100/75 transition-colors hover:text-[#F3C96A]"
                    >
                      {item.label}
                    </Link>
                  ) : (
                    <a
                      href={item.href}
                      className="text-emerald-100/75 transition-colors hover:text-[#F3C96A]"
                    >
                      {item.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-emerald-100/55 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>&copy; 2026 Olerai Ranchly. Built in Kenya.</span>
          <span>Farmer · Veterinarian · Agro-Vet</span>
        </div>
      </div>
    </footer>
  );
}
