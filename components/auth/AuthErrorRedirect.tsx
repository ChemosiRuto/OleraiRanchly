'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Handles Supabase auth error params that can leak to the root page when a
 * password reset / confirmation link is expired or invalid. Instead of showing
 * raw error params, redirects the user to the login page with a friendly
 * authError banner they can act on.
 */
export default function AuthErrorRedirect() {
  const router = useRouter();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const errorCode = params.get('error_code');
    const error = params.get('error');
    const errorDescription = params.get('error_description') ?? '';

    const isRecoveryError =
      errorCode === 'otp_expired' ||
      (error === 'access_denied' &&
        (errorDescription.includes('invalid') ||
          errorDescription.includes('expired') ||
          errorDescription.includes('recovery')));

    if (isRecoveryError && window.location.pathname === '/') {
      router.replace('/login?authError=recovery');
    }
  }, [router]);

  return null;
}
