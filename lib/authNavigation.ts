import { createClient } from '@/lib/supabase/client';
import { sanitizeInternalRedirectPath } from '@/lib/security';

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

export function clearLocalAuthAndWorkspaceCaches(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (
        key &&
        (key.startsWith('olerai') ||
          key.startsWith('sb-') ||
          key.startsWith('ranchly') ||
          key.startsWith('agro_') ||
          key.startsWith('vet_'))
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // Ignore storage restrictions
  }
  try {
    window.sessionStorage.clear();
  } catch {
    // Ignore storage restrictions
  }
}

function resolveSameOriginUrl(path: string, fallback = '/portal#workspaces'): string {
  const safePath = sanitizeInternalRedirectPath(path, fallback);
  const resolved = new URL(safePath, window.location.origin);
  if (resolved.origin !== window.location.origin) {
    return new URL(fallback, window.location.origin).toString();
  }
  return resolved.toString();
}

/**
 * Performs a full browser navigation to a safe same-origin path after an auth
 * state transition (sign-in, sign-up, password update, or sign-out).
 */
export function navigateWithSessionReload(path: string): void {
  flushNativeCookiesIfAvailable();
  window.location.assign(resolveSameOriginUrl(path));
}

/**
 * Replaces the current history entry with a full session reload so pressing
 * the Android Back button on the dashboard overview does not bounce back to /login.
 */
export function replaceWithSessionReload(path: string): void {
  flushNativeCookiesIfAvailable();
  window.location.replace(resolveSameOriginUrl(path));
}

/**
 * Signs out cleanly across both server HTTP cookies (/api/auth/logout) and
 * browser client storage, clears local workspace caches, flushes native Android
 * WebView cookies, and replaces history with /login so sign-out never leaves
 * stale tokens or cross-user data behind on shared devices.
 */
export async function signOutAndRedirect(
  redirectPath = '/login?authError=logged_out',
): Promise<void> {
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

  clearLocalAuthAndWorkspaceCaches();
  replaceWithSessionReload(redirectPath);
}
