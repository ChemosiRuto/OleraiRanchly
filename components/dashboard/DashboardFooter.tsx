import Link from 'next/link';

type DashboardFooterProps = {
  theme?: 'farmer' | 'vet' | 'agro';
};

export default function DashboardFooter({ theme = 'farmer' }: DashboardFooterProps) {
  const styles =
    theme === 'agro'
      ? {
          border: 'border-[#3a2c17]',
          text: 'text-[#95856a]',
          hover: 'hover:text-[#fbbf24]',
        }
      : theme === 'vet'
        ? {
            border: 'border-[#1C3A4A]',
            text: 'text-[#7A95A3]',
            hover: 'hover:text-[#67E8F9]',
          }
        : {
            border: 'border-[#1F3429]',
            text: 'text-[#718178]',
            hover: 'hover:text-[#6EE7B7]',
          };

  return (
    <footer className={`mt-4 border-t pt-4 pb-8 text-xs ${styles.border} ${styles.text}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>© 2026 OleraiRanchly</span>
        <div className="flex flex-wrap gap-4">
          <Link href="/privacy" className={`${styles.hover} underline-offset-4 hover:underline`}>
            Privacy Policy
          </Link>
          <Link href="/terms" className={`${styles.hover} underline-offset-4 hover:underline`}>
            Terms of Service
          </Link>
          <Link href="/account-deletion" className={`${styles.hover} underline-offset-4 hover:underline`}>
            Delete Account &amp; Data
          </Link>
        </div>
      </div>
    </footer>
  );
}
