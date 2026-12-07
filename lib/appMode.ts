export const ANDROID_APP_COOKIE = 'olerai_app_mode';
export const ANDROID_APP_SOURCE = 'android-app';
export const ANDROID_TWA_PACKAGE = 'com.olerairanchly.app';

/**
 * Detects whether a request originates from the Google Play Android app (TWA).
 * Inside the Android app, Olerai Ranchly runs strictly in Consumption-Only mode:
 * zero in-app digital checkout, zero clickable links to external web payment pages,
 * and static text-only membership notices per Google Play Payments Policy.
 */
export function isAndroidAppRequest({
  cookieValue,
  sourceParam,
  requestedWith,
  referer,
}: {
  cookieValue?: string | null;
  sourceParam?: string | string[] | null;
  requestedWith?: string | null;
  referer?: string | null;
}): boolean {
  const source = Array.isArray(sourceParam) ? sourceParam[0] : sourceParam;
  if (source === 'web') return false;
  if (source === ANDROID_APP_SOURCE) return true;
  if (cookieValue === 'android') return true;
  if (requestedWith && requestedWith.toLowerCase() === ANDROID_TWA_PACKAGE) return true;
  if (referer && referer.toLowerCase().startsWith(`android-app://${ANDROID_TWA_PACKAGE}`)) {
    return true;
  }
  return false;
}
