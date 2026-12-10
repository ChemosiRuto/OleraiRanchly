'use client';

import { useRef, useState } from 'react';
import { Loader2, LogOut } from 'lucide-react';
import { signOutAndRedirect } from '@/lib/authNavigation';

export default function PortalSignOutButton() {
  const [signingOut, setSigningOut] = useState(false);
  const inFlightRef = useRef(false);

  const handleSignOut = async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setSigningOut(true);
    await signOutAndRedirect();
  };

  return (
    <button
      type="button"
      disabled={signingOut}
      onClick={() => void handleSignOut()}
      className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold normal-case tracking-normal text-zinc-700 transition-all hover:border-[#004700] hover:text-[#004700] active:scale-[0.98] disabled:opacity-60"
    >
      {signingOut ? (
        <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
      ) : (
        <LogOut aria-hidden="true" className="size-3.5" />
      )}
      <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
    </button>
  );
}
