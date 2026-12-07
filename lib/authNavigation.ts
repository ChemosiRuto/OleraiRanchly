/**
 * Performs a full browser navigation to a safe same-origin path after an auth
 * state transition (sign-in, sign-up, password update, or sign-out).
 *
 * Full navigation guarantees freshly written or cleared Supabase SSR cookies
 * are included on the next server render across iOS Safari, Android Chrome,
 * Android TWA/PWA, and desktop browsers without stale Next.js router cache races.
 */
export function navigateWithSessionReload(path: string): void {
  const safePath = path.startsWith('/') && !path.startsWith('//') ? path : '/portal#workspaces';
  const destination = new URL(safePath, window.location.origin).toString();
  window.location.assign(destination);
}
