import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import {
  ANDROID_APP_COOKIE,
  ANDROID_APP_SOURCE,
  LAST_ROLE_COOKIE,
  isAndroidAppUserAgent,
  isAndroidTwaPackage,
  isAndroidTwaReferer,
  isAppDashboardRole,
} from './lib/appMode';
import { getSupabasePublicConfig } from './lib/supabase/config';

function applyAppModeCookie(request: NextRequest, response: NextResponse) {
  const source = request.nextUrl.searchParams.get('source');
  const requestedWith = request.headers.get('x-requested-with');
  const referer = request.headers.get('referer');
  const userAgent = request.headers.get('user-agent');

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

  if (source === 'web') {
    response.cookies.delete(ANDROID_APP_COOKIE);
    return;
  }

  if (
    source === ANDROID_APP_SOURCE ||
    isAndroidTwaPackage(requestedWith) ||
    isAndroidTwaReferer(referer) ||
    isAndroidAppUserAgent(userAgent)
  ) {
    response.cookies.set(ANDROID_APP_COOKIE, 'android', {
      path: '/',
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 30,
    });
  }
}

export async function proxy(request: NextRequest) {
  const config = getSupabasePublicConfig();
  if (!config) {
    const res = NextResponse.next({ request });
    applyAppModeCookie(request, res);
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

  applyAppModeCookie(request, response);
  return response;
}

export const config = {
  matcher: [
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
