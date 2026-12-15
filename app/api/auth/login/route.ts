import { createServerClient } from '@supabase/ssr';
import { createClient as createServiceRoleClient } from '@supabase/supabase-js';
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

/**
 * Best-effort check (service-role only): was this email's account permanently
 * deleted? Used solely to turn a confusing generic "incorrect credentials"
 * failure into clear "account deleted — re-register" guidance. Returns false
 * whenever the check cannot run, preserving the generic response.
 */
async function wasAccountDeleted(email: string): Promise<boolean> {
  try {
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    const config = getSupabasePublicConfig();
    if (!serviceRoleKey || !config) return false;

    const admin = createServiceRoleClient(config.url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const escapedEmail = email.replace(/[%_\\]/g, '\\$&');
    const { data, error } = await admin
      .from('account_deletion_requests')
      .select('id')
      .ilike('email', escapedEmail)
      .in('status', ['completed', 'data_purged'])
      .limit(1);
    return !error && Boolean(data && data.length > 0);
  } catch {
    return false;
  }
}

/**
 * Seamless access restoration after account deletion. If the user's auth
 * record survived deletion (service-role key not configured when they
 * deleted), their workspace data was already permanently purged and their
 * profile row removed — recreate the profile shell so sign-in lands them in
 * a fresh workspace as usual. Never blocks sign-in: any failure is ignored
 * and dashboard init remains the fallback.
 */
async function restoreAccessAfterDeletion(
  supabase: ReturnType<typeof createServerClient>,
  user: { id: string; email?: string; user_metadata?: Record<string, unknown> },
): Promise<void> {
  try {
    const { error: restoreError } = await supabase.rpc('restore_deleted_account');
    if (!restoreError) return;

    // Pre-migration fallback: recreate the profile directly when missing.
    const { data: profile } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', user.id)
      .maybeSingle();
    if (profile) return;

    const metadata = user.user_metadata ?? {};
    const metaText = (key: string): string => {
      const value = metadata[key];
      return typeof value === 'string' && value.trim() ? value.trim() : '';
    };
    const firstName = metaText('first_name');
    const lastName = metaText('last_name');
    const fullName =
      metaText('full_name') || [firstName, lastName].filter(Boolean).join(' ') || user.email || '';

    await supabase.from('profiles').insert({
      id: user.id,
      first_name: firstName || null,
      last_name: lastName || null,
      full_name: fullName || null,
      role: metaText('role') || 'Veterinarian',
    });
  } catch {
    // Restoration is best-effort; sign-in itself has already succeeded.
  }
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
      if (await wasAccountDeleted(email)) {
        return NextResponse.json(
          {
            ok: false,
            code: 'account_deleted',
            error: 'This account has been deleted. Create a new account with this email to start fresh.',
          },
          { status: 401 },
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

    // If this account was previously deleted but its auth record survived,
    // restore access to a fresh workspace before routing to any dashboard.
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
