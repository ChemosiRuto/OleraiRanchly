import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import {
  ANDROID_APP_COOKIE,
  LAST_ROLE_COOKIE,
  isAndroidAppRequest,
  resolvePreferredDashboardPath,
  type AppDashboardRole,
} from '@/lib/appMode';
import type { DashboardAccess } from '@/lib/dashboardAccess';
import { getSupabasePublicConfig } from '@/lib/supabase/config';

export const dynamic = 'force-dynamic';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PERSISTENT_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

type PendingCookie = {
  name: string;
  value: string;
  options?: Parameters<NextResponse['cookies']['set']>[2];
};

function parseAccess(res: { data: unknown; error: unknown }): DashboardAccess | null {
  if (res.error || !res.data || typeof res.data !== 'object') return null;
  return res.data as DashboardAccess;
}

function getSafeNextPath(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  if (trimmed === '/login' || trimmed.startsWith('/login?')) return null;
  return trimmed;
}

export async function POST(request: NextRequest) {
  const config = getSupabasePublicConfig();
  if (!config) {
    return NextResponse.json(
      { ok: false, code: 'configuration', error: 'Authentication service is unavailable.' },
      { status: 503 },
    );
  }

  let body: { email?: unknown; password?: unknown; nextPath?: unknown };
  try {
    body = (await request.json()) as { email?: unknown; password?: unknown; nextPath?: unknown };
  } catch {
    return NextResponse.json(
      { ok: false, code: 'invalid_request', error: 'Invalid sign-in payload.' },
      { status: 400 },
    );
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const safeNext = getSafeNextPath(body.nextPath);

  if (!email || !EMAIL_PATTERN.test(email)) {
    return NextResponse.json(
      { ok: false, code: 'invalid_email', error: 'Enter a valid email address.' },
      { status: 400 },
    );
  }

  if (!password) {
    return NextResponse.json(
      { ok: false, code: 'missing_password', error: 'Enter your password to continue.' },
      { status: 400 },
    );
  }

  const pendingCookies: PendingCookie[] = [];
  const supabase = createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          pendingCookies.push({ name, value, options });
        });
      },
    },
  });

  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      const lower = error.message?.toLowerCase() ?? '';
      if (lower.includes('email not confirmed')) {
        return NextResponse.json(
          { ok: false, code: 'email_not_confirmed', error: 'Email address not confirmed.' },
          { status: 403 },
        );
      }
      if (error.status === 429 || lower.includes('too many') || lower.includes('rate limit')) {
        return NextResponse.json(
          { ok: false, code: 'rate_limited', error: 'Too many sign-in attempts.' },
          { status: 429 },
        );
      }
      return NextResponse.json(
        { ok: false, code: 'invalid_credentials', error: 'Incorrect email or password.' },
        { status: 401 },
      );
    }

    if (!data.session) {
      return NextResponse.json(
        { ok: false, code: 'no_session', error: 'Sign-in did not establish an active session.' },
        { status: 401 },
      );
    }

    const isAndroidApp = isAndroidAppRequest({
      cookieValue: request.cookies.get(ANDROID_APP_COOKIE)?.value,
      sourceParam: request.nextUrl.searchParams.get('source'),
      requestedWith: request.headers.get('x-requested-with'),
      referer: request.headers.get('referer'),
      userAgent: request.headers.get('user-agent'),
    });

    let redirectTo = safeNext ?? '/portal#workspaces';

    if (!safeNext && isAndroidApp) {
      try {
        const rpcLookup = Promise.all([
          supabase.rpc('get_dashboard_access', { p_role: 'farmer' }),
          supabase.rpc('get_dashboard_access', { p_role: 'veterinarian' }),
          supabase.rpc('get_dashboard_access', { p_role: 'agro-chemist' }),
        ]);
        const softTimeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000));
        const results = await Promise.race([rpcLookup, softTimeout]);

        if (results) {
          const [farmerRes, vetRes, agroRes] = results;
          const accessByRole: Record<AppDashboardRole, DashboardAccess | null> = {
            farmer: parseAccess(farmerRes),
            veterinarian: parseAccess(vetRes),
            'agro-chemist': parseAccess(agroRes),
          };

          const preferredDashboard = resolvePreferredDashboardPath(
            accessByRole,
            request.cookies.get(LAST_ROLE_COOKIE)?.value,
          );
          redirectTo = preferredDashboard ?? '/portal';
        } else {
          redirectTo = '/portal';
        }
      } catch {
        redirectTo = '/portal';
      }
    }

    const response = NextResponse.json({ ok: true, redirectTo }, { status: 200 });
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
    response.headers.set('Pragma', 'no-cache');

    // Commit Supabase SSR cookies directly on the HTTP response as persistent cookies
    // so Android WebView persists them cleanly across navigations and app restarts.
    for (const cookie of pendingCookies) {
      const options = cookie.options ?? {};
      const isClearing = cookie.value === '' || options.maxAge === 0;
      response.cookies.set(cookie.name, cookie.value, {
        ...options,
        path: options.path ?? '/',
        sameSite: options.sameSite ?? 'lax',
        secure: options.secure ?? process.env.NODE_ENV === 'production',
        ...(isClearing
          ? {}
          : options.maxAge === undefined && options.expires === undefined
            ? { maxAge: PERSISTENT_COOKIE_MAX_AGE }
            : {}),
      });
    }

    if (isAndroidApp) {
      response.cookies.set(ANDROID_APP_COOKIE, 'android', {
        path: '/',
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: PERSISTENT_COOKIE_MAX_AGE,
      });
    }

    return response;
  } catch {
    return NextResponse.json(
      { ok: false, code: 'network_error', error: 'Could not reach the sign-in service.' },
      { status: 502 },
    );
  }
}
