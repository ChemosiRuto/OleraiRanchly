import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import {
  ANDROID_APP_COOKIE,
  LAST_ROLE_COOKIE,
  isAndroidAppRequest,
  resolvePreferredDashboardPath,
  type AppDashboardRole,
} from '@/lib/appMode';
import {
  getPrelaunchFreeAccess,
  isPrelaunchFreeAccessEmail,
  type DashboardAccess,
} from '@/lib/dashboardAccess';
import {
  PRIVATE_NO_STORE_HEADERS,
  checkRateLimit,
  getClientIp,
  sanitizeInternalRedirectPath,
  verifySameOrigin,
} from '@/lib/security';
import { getSupabasePublicConfig } from '@/lib/supabase/config';

export const dynamic = 'force-dynamic';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PERSISTENT_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;
const MAX_EMAIL_LENGTH = 254;
const MAX_PASSWORD_LENGTH = 128;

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
  const safe = sanitizeInternalRedirectPath(value, '');
  if (!safe) return null;
  if (safe === '/login' || safe.startsWith('/login?')) return null;
  return safe;
}

function jsonNoStore(body: unknown, status: number, extraHeaders?: Record<string, string>) {
  return NextResponse.json(body, {
    status,
    headers: {
      ...PRIVATE_NO_STORE_HEADERS,
      Pragma: 'no-cache',
      ...extraHeaders,
    },
  });
}

/**
 * Seamless access restoration after account deletion when an auth record survived.
 * Never sources roles from untrusted user_metadata.
 */
async function restoreAccessAfterDeletion(
  supabase: ReturnType<typeof createServerClient>,
  user: { id: string; email?: string; user_metadata?: Record<string, unknown> },
): Promise<void> {
  try {
    const { error: restoreError } = await supabase.rpc('restore_deleted_account');
    if (!restoreError) return;

    const { data: profile } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', user.id)
      .maybeSingle();
    if (profile) return;

    const metadata = user.user_metadata ?? {};
    const metaText = (key: string): string => {
      const value = metadata[key];
      return typeof value === 'string' && value.trim() ? value.trim().slice(0, 80) : '';
    };
    const firstName = metaText('first_name');
    const lastName = metaText('last_name');
    const fullName =
      metaText('full_name') || [firstName, lastName].filter(Boolean).join(' ') || '';

    await supabase.from('profiles').insert({
      id: user.id,
      first_name: firstName || null,
      last_name: lastName || null,
      full_name: fullName || null,
      role: 'farmer',
    });
  } catch {
    // Restoration is best-effort; sign-in itself has already succeeded.
  }
}

export async function POST(request: NextRequest) {
  const originCheck = verifySameOrigin(request);
  if (!originCheck.ok) {
    return jsonNoStore({ ok: false, code: 'forbidden_origin', error: originCheck.reason }, 403);
  }

  const config = getSupabasePublicConfig();
  if (!config) {
    return jsonNoStore(
      { ok: false, code: 'configuration', error: 'Authentication service is unavailable.' },
      503,
    );
  }

  const clientIp = getClientIp(request);
  const ipLimit = checkRateLimit(`login:ip:${clientIp}`, 25, 5 * 60 * 1000);
  if (!ipLimit.allowed) {
    return jsonNoStore(
      { ok: false, code: 'rate_limited', error: 'Too many sign-in attempts. Try again shortly.' },
      429,
      { 'Retry-After': String(ipLimit.retryAfterSeconds) },
    );
  }

  let body: { email?: unknown; password?: unknown; nextPath?: unknown };
  try {
    body = (await request.json()) as { email?: unknown; password?: unknown; nextPath?: unknown };
  } catch {
    return jsonNoStore({ ok: false, code: 'invalid_request', error: 'Invalid sign-in payload.' }, 400);
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const safeNext = getSafeNextPath(body.nextPath);

  if (!email || email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    return jsonNoStore({ ok: false, code: 'invalid_email', error: 'Enter a valid email address.' }, 400);
  }

  if (!password || password.length > MAX_PASSWORD_LENGTH) {
    return jsonNoStore(
      { ok: false, code: 'missing_password', error: 'Enter your password to continue.' },
      400,
    );
  }

  const accountLimit = checkRateLimit(`login:acct:${clientIp}:${email}`, 10, 5 * 60 * 1000);
  if (!accountLimit.allowed) {
    return jsonNoStore(
      { ok: false, code: 'rate_limited', error: 'Too many sign-in attempts. Try again shortly.' },
      429,
      { 'Retry-After': String(accountLimit.retryAfterSeconds) },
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
        return jsonNoStore(
          { ok: false, code: 'email_not_confirmed', error: 'Email address not confirmed.' },
          403,
        );
      }
      if (error.status === 429 || lower.includes('too many') || lower.includes('rate limit')) {
        return jsonNoStore(
          { ok: false, code: 'rate_limited', error: 'Too many sign-in attempts.' },
          429,
        );
      }
      // Uniform invalid-credentials response (prevents account / deleted-email enumeration)
      return jsonNoStore(
        { ok: false, code: 'invalid_credentials', error: 'Incorrect email or password.' },
        401,
      );
    }

    if (!data.session) {
      return jsonNoStore(
        { ok: false, code: 'no_session', error: 'Sign-in did not establish an active session.' },
        401,
      );
    }

    await restoreAccessAfterDeletion(supabase, data.user);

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
        if (isPrelaunchFreeAccessEmail(data.user.email)) {
          const freeAccess = getPrelaunchFreeAccess();
          const accessByRole: Record<AppDashboardRole, DashboardAccess | null> = {
            farmer: freeAccess,
            veterinarian: freeAccess,
            'agro-chemist': freeAccess,
          };
          const preferredDashboard = resolvePreferredDashboardPath(
            accessByRole,
            request.cookies.get(LAST_ROLE_COOKIE)?.value,
          );
          redirectTo = preferredDashboard ?? '/portal';
        } else {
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
        }
      } catch {
        redirectTo = '/portal';
      }
    }

    const response = jsonNoStore({ ok: true, redirectTo }, 200);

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
    return jsonNoStore(
      { ok: false, code: 'network_error', error: 'Could not reach the sign-in service.' },
      502,
    );
  }
}
