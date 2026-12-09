export const ANDROID_APP_COOKIE = 'olerai_app_mode';
export const LAST_ROLE_COOKIE = 'olerai_last_role';
export const ANDROID_APP_SOURCE = 'android-app';
export const ANDROID_APP_USER_AGENT_TOKEN = 'OleraiRanchlyAndroidApp';
export const ANDROID_TWA_PACKAGE = 'com.olerairanchly.app';
export const ANDROID_TWA_PACKAGES = [
  'com.olerairanchly.app',
  'app.vercel.olerai_ranchly.twa',
] as const;

export type AppDashboardRole = 'farmer' | 'veterinarian' | 'agro-chemist';

export function isAppDashboardRole(value?: string | null): value is AppDashboardRole {
  return value === 'farmer' || value === 'veterinarian' || value === 'agro-chemist';
}

export function dashboardPathForRole(role: AppDashboardRole): string {
  return `/dashboard/${role}`;
}

export function resolvePreferredDashboardPath(
  accessByRole: Partial<
    Record<AppDashboardRole, { allowed?: boolean; reason?: string } | null>
  >,
  preferredRole?: string | null,
): string | null {
  if (isAppDashboardRole(preferredRole) && accessByRole[preferredRole]?.allowed) {
    return dashboardPathForRole(preferredRole);
  }

  const orderedRoles: AppDashboardRole[] = ['farmer', 'veterinarian', 'agro-chemist'];
  const paidRole = orderedRoles.find(
    (role) => accessByRole[role]?.allowed && accessByRole[role]?.reason === 'paid',
  );
  if (paidRole) return dashboardPathForRole(paidRole);

  const unlockedRole = orderedRoles.find((role) => accessByRole[role]?.allowed);
  return unlockedRole ? dashboardPathForRole(unlockedRole) : null;
}

export function isAndroidTwaPackage(value?: string | null): boolean {
  if (!value) return false;
  const normalized = value.trim().toLowerCase();
  return ANDROID_TWA_PACKAGES.some((pkg) => pkg === normalized);
}

export function isAndroidTwaReferer(referer?: string | null): boolean {
  if (!referer) return false;
  const normalized = referer.trim().toLowerCase();
  return ANDROID_TWA_PACKAGES.some((pkg) => normalized.startsWith(`android-app://${pkg}`));
}

export function isAndroidAppUserAgent(userAgent?: string | null): boolean {
  if (!userAgent) return false;
  return userAgent.includes(ANDROID_APP_USER_AGENT_TOKEN);
}

/**
 * Detects whether a request originates from the Android app (Capacitor shell or TWA).
 * Inside the Android app, Olerai Ranchly runs strictly in Consumption-Only mode:
 * zero in-app digital checkout, zero clickable links to external web payment pages,
 * and static text-only membership notices per Google Play Payments Policy.
 */
export function isAndroidAppRequest({
  cookieValue,
  sourceParam,
  requestedWith,
  referer,
  userAgent,
}: {
  cookieValue?: string | null;
  sourceParam?: string | string[] | null;
  requestedWith?: string | null;
  referer?: string | null;
  userAgent?: string | null;
}): boolean {
  const source = Array.isArray(sourceParam) ? sourceParam[0] : sourceParam;
  if (source === 'web') return false;
  if (source === ANDROID_APP_SOURCE) return true;
  if (cookieValue === 'android') return true;
  if (isAndroidTwaPackage(requestedWith)) return true;
  if (isAndroidTwaReferer(referer)) return true;
  if (isAndroidAppUserAgent(userAgent)) return true;
  return false;
}
