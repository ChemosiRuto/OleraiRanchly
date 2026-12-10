import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabasePublicConfig } from '@/lib/supabase/config';

export const dynamic = 'force-dynamic';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PERSISTENT_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

type PendingCookie = {
  name: string;
  value: string;
  options?: Parameters<NextResponse['cookies']['set']>[2];
};

function resolvePublicOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  if (forwardedHost && process.env.NODE_ENV !== 'development') {
    const forwardedProto =
      request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
    return `${forwardedProto}://${forwardedHost}`;
  }
  return new URL(request.url).origin;
}

export async function POST(request: NextRequest) {
  const config = getSupabasePublicConfig();
  if (!config) {
    return NextResponse.json(
      { ok: false, code: 'configuration', error: 'Authentication service is unavailable.' },
      { status: 503 },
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
    return NextResponse.json(
      { ok: false, code: 'invalid_request', error: 'Invalid sign-up request.' },
      { status: 400 },
    );
  }

  const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
  const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!firstName || !lastName) {
    return NextResponse.json(
      { ok: false, code: 'invalid_name', error: 'Enter both your first name and last name.' },
      { status: 400 },
    );
  }
  if (!email || !EMAIL_PATTERN.test(email)) {
    return NextResponse.json(
      { ok: false, code: 'invalid_email', error: 'Enter a valid email address.' },
      { status: 400 },
    );
  }
  if (password.length < 8) {
    return NextResponse.json(
      { ok: false, code: 'weak_password', error: 'Password must be at least 8 characters.' },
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
    const publicOrigin = resolvePublicOrigin(request);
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
        return NextResponse.json(
          { ok: false, code: 'rate_limited', error: 'Too many sign-up attempts.' },
          { status: 429 },
        );
      }
      if (lower.includes('already registered') || lower.includes('already exists')) {
        return NextResponse.json(
          { ok: false, code: 'already_exists', error: 'An account with this email already exists.' },
          { status: 409 },
        );
      }
      return NextResponse.json(
        { ok: false, code: 'signup_failed', error: 'Could not create account.' },
        { status: 400 },
      );
    }

    const hasSession = Boolean(data.session);
    const response = NextResponse.json(
      {
        ok: true,
        hasSession,
        redirectTo: hasSession ? '/account/verified' : null,
      },
      { status: 200 },
    );
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
    response.headers.set('Pragma', 'no-cache');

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
    return NextResponse.json(
      { ok: false, code: 'network_error', error: 'Could not reach the sign-up service.' },
      { status: 502 },
    );
  }
}
