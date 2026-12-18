import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import {
  ANDROID_APP_COOKIE,
  ANDROID_APP_SOURCE,
  LAST_ROLE_COOKIE,
  isAndroidAppRequest,
  isAppDashboardRole,
  isNativeAndroidSignal,
} from './lib/appMode';
import { getSupabasePublicConfig } from './lib/supabase/config';

const PRIVATE_NO_STORE_PREFIXES = [
  '/portal',
  '/billing',
  '/dashboard',
  '/account',
  '/account-deletion',
  '/api/account',
  '/api/billing',
  '/api/reports',
];

function shouldDisableCaching(pathname: string): boolean {
  return PRIVATE_NO_STORE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function applyAppModeAndSecurityHeaders(request: NextRequest, response: NextResponse) {
  const source = request.nextUrl.searchParams.get('source');
  const requestedWith = request.headers.get('x-requested-with');
  const referer = request.headers.get('referer');
  const userAgent = request.headers.get('user-agent');
  const nativeAndroid = isNativeAndroidSignal({ requestedWith, referer, userAgent });

  if (shouldDisableCaching(request.nextUrl.pathname)) {
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  }

  const dashboardMatch = request.nextUrl.pathname.match(/^\/dashboard\/([^/]+)/);
  const matchedRole = dashboardMatch?.[1];
  if (isAppDashboardRole(matchedRole)) {
    response.cookies.set(LAST_ROLE_COOKIE, matchedRole, {
      path: '/',
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 30,
    });
  }

  if (source === 'web' && !nativeAndroid) {
    response.cookies.delete(ANDROID_APP_COOKIE);
    return;
  }

  if (source === ANDROID_APP_SOURCE || nativeAndroid) {
    response.cookies.set(ANDROID_APP_COOKIE, 'android', {
      path: '/',
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 30,
    });
  }
}

export async function proxy(request: NextRequest) {
  const inAndroidApp = isAndroidAppRequest({
    cookieValue: request.cookies.get(ANDROID_APP_COOKIE)?.value,
    sourceParam: request.nextUrl.searchParams.get('source'),
    requestedWith: request.headers.get('x-requested-with'),
    referer: request.headers.get('referer'),
    userAgent: request.headers.get('user-agent'),
  });

  // Never serve the web marketing/pricing landing page inside the Android app shell.
  if (request.nextUrl.pathname === '/' && inAndroidApp) {
    const portalUrl = new URL('/portal?source=android-app', request.url);
    const redirectRes = NextResponse.redirect(portalUrl);
    applyAppModeAndSecurityHeaders(request, redirectRes);
    return redirectRes;
  }

  const config = getSupabasePublicConfig();
  if (!config) {
    const res = NextResponse.next({ request });
    applyAppModeAndSecurityHeaders(request, res);
    return res;
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  try {
    await supabase.auth.getClaims();
  } catch {
    // Allow request to proceed cleanly if upstream auth refresh briefly fails
  }

  applyAppModeAndSecurityHeaders(request, response);
  return response;
}

export const config = {
  matcher: [
    '/',
    '/login',
    '/portal/:path*',
    '/billing/:path*',
    '/dashboard/:path*',
    '/api/account/:path*',
    '/api/billing/:path*',
    '/api/reports/:path*',
    '/auth/:path*',
    '/account/:path*',
    '/account-deletion',
    '/privacy',
    '/terms',
  ],
};
