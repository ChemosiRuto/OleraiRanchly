import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { LAST_ROLE_COOKIE } from '@/lib/appMode';
import { PRIVATE_NO_STORE_HEADERS, verifySameOrigin } from '@/lib/security';
import { getSupabasePublicConfig } from '@/lib/supabase/config';

export const dynamic = 'force-dynamic';

type PendingCookie = {
  name: string;
  value: string;
  options?: Parameters<NextResponse['cookies']['set']>[2];
};

export async function POST(request: NextRequest) {
  const originCheck = verifySameOrigin(request);
  if (!originCheck.ok) {
    return NextResponse.json(
      { ok: false, error: originCheck.reason },
      { status: 403, headers: PRIVATE_NO_STORE_HEADERS },
    );
  }

  const config = getSupabasePublicConfig();
  const pendingCookies: PendingCookie[] = [];

  if (config) {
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

    await supabase.auth.signOut().catch(() => {});
  }

  const response = NextResponse.json({ ok: true }, { status: 200 });
  response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  response.headers.set('Pragma', 'no-cache');

  for (const cookie of pendingCookies) {
    response.cookies.set(cookie.name, cookie.value, {
      ...(cookie.options ?? {}),
      path: cookie.options?.path ?? '/',
      sameSite: cookie.options?.sameSite ?? 'lax',
      secure: cookie.options?.secure ?? process.env.NODE_ENV === 'production',
    });
  }

  // Also explicitly expire any residual Supabase auth cookies so Android WebView cannot keep stale tokens
  for (const existing of request.cookies.getAll()) {
    if (existing.name.startsWith('sb-') && existing.name.includes('auth-token')) {
      response.cookies.set(existing.name, '', {
        path: '/',
        maxAge: 0,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
      });
    }
  }

  // Clear last role on explicit sign-out while preserving olerai_app_mode cookie
  response.cookies.delete(LAST_ROLE_COOKIE);
  return response;
}
