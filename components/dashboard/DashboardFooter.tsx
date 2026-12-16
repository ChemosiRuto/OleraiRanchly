import Link from 'next/link';

export default function DashboardFooter() {
  return (
    <footer className="mt-8 border-t border-[#1F3429]/50 pt-5 pb-10 text-xs text-[#718178]">
      <div className="flex flex-wrap justify-between gap-3">
        <span>© 2026 Olerai Ranchly</span>
        <div className="flex gap-4">
          <Link href="/privacy" className="hover:text-[#6EE7B7] underline-offset-4">
            Privacy Policy
          </Link>
          <Link href="/terms" className="hover:text-[#6EE7B7] underline-offset-4">
            Terms of Service
          </Link>
          <Link href="/account-deletion" className="hover:text-[#6EE7B7] underline-offset-4">
            Delete Account &amp; Data
          </Link>
        </div>
      </div>
    </footer>
  );
}
