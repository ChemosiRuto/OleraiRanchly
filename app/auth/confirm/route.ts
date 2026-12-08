import { createServerClient } from '@supabase/ssr';
import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabasePublicConfig } from '@/lib/supabase/config';

export const dynamic = 'force-dynamic';

function resolveRequestOrigin(request: NextRequest, fallbackOrigin: string): string {
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  if (forwardedHost && process.env.NODE_ENV !== 'development') {
    const forwardedProto =
      request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
    return `${forwardedProto}://${forwardedHost}`;
  }
  return fallbackOrigin;
}

function getDefaultNextPath(type: EmailOtpType | null): string {
  if (type === 'recovery') return '/account/update-password';
  if (type === 'signup' || type === 'email') return '/account/verified';
  return '/portal#workspaces';
}

function getSafeNextPath(value: string | null, origin: string, fallbackPath: string) {
  if (!value?.startsWith('/') || value.startsWith('//')) return new URL(fallbackPath, origin);

  const target = new URL(value, origin);
  return target.origin === origin ? target : new URL(fallbackPath, origin);
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const publicOrigin = resolveRequestOrigin(request, requestUrl.origin);
  const code = requestUrl.searchParams.get('code');
  const tokenHash = requestUrl.searchParams.get('token_hash');
  const type = requestUrl.searchParams.get('type') as EmailOtpType | null;
  const fallbackNext = getDefaultNextPath(type);
  const redirectUrl = getSafeNextPath(requestUrl.searchParams.get('next'), publicOrigin, fallbackNext);
  const errorKind =
    type === 'recovery' || redirectUrl.pathname === '/account/update-password'
      ? 'recovery'
      : 'confirmation';
  const config = getSupabasePublicConfig();

  if (!config) {
    return NextResponse.redirect(new URL('/login?authError=configuration', publicOrigin));
  }

  if (!code && (!tokenHash || !type)) {
    return NextResponse.redirect(new URL(`/login?authError=${errorKind}`, publicOrigin));
  }

  const response = NextResponse.redirect(redirectUrl);
  response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  response.headers.set('Pragma', 'no-cache');
  response.headers.set('Expires', '0');

  const supabase = createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  try {
    const { error } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: type! });

    if (error) {
      return NextResponse.redirect(new URL(`/login?authError=${errorKind}`, publicOrigin));
    }
  } catch {
    return NextResponse.redirect(new URL(`/login?authError=${errorKind}`, publicOrigin));
  }

  return response;
}
