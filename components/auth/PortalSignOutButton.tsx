'use client';

import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { navigateWithSessionReload } from '@/lib/authNavigation';
import { createClient } from '@/lib/supabase/client';

export default function PortalSignOutButton() {
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    const supabase = createClient();
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    navigateWithSessionReload('/login?authError=logged_out');
  };

  return (
    <button
      type="button"
      disabled={signingOut}
      onClick={() => void handleSignOut()}
      className="inline-flex min-h-9 items-center gap-1.5 rounded-sm border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold normal-case tracking-normal text-zinc-700 transition-colors hover:border-[#004700] hover:text-[#004700] disabled:opacity-60"
    >
      <LogOut aria-hidden="true" className="size-3.5" />
      <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
    </button>
  );
}
