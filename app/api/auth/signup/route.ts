import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { ANDROID_APP_COOKIE, isAndroidAppRequest } from '@/lib/appMode';
import {
  PRIVATE_NO_STORE_HEADERS,
  checkRateLimit,
  getClientIp,
  resolveSafeRequestOrigin,
  verifySameOrigin,
} from '@/lib/security';
import { getSupabasePublicConfig } from '@/lib/supabase/config';

export const dynamic = 'force-dynamic';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PERSISTENT_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;
const MAX_NAME_LENGTH = 80;
const MAX_EMAIL_LENGTH = 254;
const MAX_PASSWORD_LENGTH = 128;

type PendingCookie = {
  name: string;
  value: string;
  options?: Parameters<NextResponse['cookies']['set']>[2];
};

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

export async function POST(request: NextRequest) {
  const originCheck = verifySameOrigin(request);
  if (!originCheck.ok) {
    return jsonNoStore({ ok: false, code: 'forbidden_origin', error: originCheck.reason }, 403);
  }

  const inAndroidApp = isAndroidAppRequest({
    cookieValue: request.cookies.get(ANDROID_APP_COOKIE)?.value,
    sourceParam: request.nextUrl.searchParams.get('source'),
    requestedWith: request.headers.get('x-requested-with'),
    referer: request.headers.get('referer'),
    userAgent: request.headers.get('user-agent'),
  });
  if (inAndroidApp) {
    return jsonNoStore(
      {
        ok: false,
        code: 'android_consumption_only',
        error: 'New account registration is not available in this Android app.',
      },
      403,
    );
  }

  const config = getSupabasePublicConfig();
  if (!config) {
    return jsonNoStore(
      { ok: false, code: 'configuration', error: 'Authentication service is unavailable.' },
      503,
    );
  }

  const clientIp = getClientIp(request);
  const ipLimit = checkRateLimit(`signup:ip:${clientIp}`, 10, 15 * 60 * 1000);
  if (!ipLimit.allowed) {
    return jsonNoStore(
      { ok: false, code: 'rate_limited', error: 'Too many sign-up attempts. Please wait and try again.' },
      429,
      { 'Retry-After': String(ipLimit.retryAfterSeconds) },
    );
  }

  let body: {
    firstName?: unknown;
    lastName?: unknown;
    email?: unknown;
    password?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonNoStore({ ok: false, code: 'invalid_request', error: 'Invalid sign-up request.' }, 400);
  }

  const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
  const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (
    !firstName ||
    !lastName ||
    firstName.length > MAX_NAME_LENGTH ||
    lastName.length > MAX_NAME_LENGTH
  ) {
    return jsonNoStore(
      { ok: false, code: 'invalid_name', error: 'Enter a valid first name and last name.' },
      400,
    );
  }
  if (!email || email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    return jsonNoStore(
      { ok: false, code: 'invalid_email', error: 'Enter a valid email address.' },
      400,
    );
  }
  if (password.length < 8 || password.length > MAX_PASSWORD_LENGTH) {
    return jsonNoStore(
      { ok: false, code: 'weak_password', error: 'Password must be between 8 and 128 characters.' },
      400,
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
    const publicOrigin = resolveSafeRequestOrigin(request);
    const emailRedirectTo = `${publicOrigin}/auth/callback?next=${encodeURIComponent('/account/verified')}`;
    const fullName = `${firstName} ${lastName}`;

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo,
        data: {
          first_name: firstName,
          last_name: lastName,
          full_name: fullName,
        },
      },
    });

    if (error) {
      const lower = error.message?.toLowerCase() ?? '';
      if (error.status === 429 || lower.includes('rate limit') || lower.includes('too many')) {
        return jsonNoStore(
          { ok: false, code: 'rate_limited', error: 'Too many sign-up attempts.' },
          429,
        );
      }
      // Return generic non-enumerating success for already-registered addresses
      if (lower.includes('already registered') || lower.includes('already exists')) {
        return jsonNoStore({ ok: true, hasSession: false, redirectTo: null }, 200);
      }
      return jsonNoStore(
        { ok: false, code: 'signup_failed', error: 'Could not create account.' },
        400,
      );
    }

    const hasSession = Boolean(data.session);
    const response = jsonNoStore(
      {
        ok: true,
        hasSession,
        redirectTo: hasSession ? '/account/verified' : null,
      },
      200,
    );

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

    return response;
  } catch {
    return jsonNoStore(
      { ok: false, code: 'network_error', error: 'Could not reach the sign-up service.' },
      502,
    );
  }
}
