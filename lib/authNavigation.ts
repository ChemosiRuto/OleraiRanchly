import { createClient } from '@/lib/supabase/client';

declare global {
  interface Window {
    OleraiNative?: {
      flushCookies?: () => void;
    };
  }
}

function flushNativeCookiesIfAvailable(): void {
  try {
    window.OleraiNative?.flushCookies?.();
  } catch {
    // Ignore when running outside the native Android shell
  }
}

/**
 * Performs a full browser navigation to a safe same-origin path after an auth
 * state transition (sign-in, sign-up, password update, or sign-out).
 */
export function navigateWithSessionReload(path: string): void {
  flushNativeCookiesIfAvailable();
  const safePath = path.startsWith('/') && !path.startsWith('//') ? path : '/portal#workspaces';
  const destination = new URL(safePath, window.location.origin).toString();
  window.location.assign(destination);
}

/**
 * Replaces the current history entry with a full session reload so pressing
 * the Android Back button on the dashboard overview does not bounce back to /login.
 */
export function replaceWithSessionReload(path: string): void {
  flushNativeCookiesIfAvailable();
  const safePath = path.startsWith('/') && !path.startsWith('//') ? path : '/portal#workspaces';
  const destination = new URL(safePath, window.location.origin).toString();
  window.location.replace(destination);
}

/**
 * Signs out cleanly across both server HTTP cookies (/api/auth/logout) and
 * browser client storage, flushes native Android WebView cookies, and replaces
 * history with /login so sign-out never hangs or leaves stale tokens behind.
 */
export async function signOutAndRedirect(): Promise<void> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5000);

  try {
    const supabase = createClient();
    await Promise.allSettled([
      fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal,
      }),
      supabase ? supabase.auth.signOut({ scope: 'local' }) : Promise.resolve(),
    ]);
  } catch {
    // Proceed cleanly even if the network dropped during sign-out
  } finally {
    window.clearTimeout(timeout);
  }

  replaceWithSessionReload('/login?authError=logged_out');
}
