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
 *
 * Full navigation guarantees freshly written or cleared Supabase SSR cookies
 * are included on the next server render across iOS Safari, Android Chrome,
 * Android Capacitor WebView, and desktop browsers without stale router cache races.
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
