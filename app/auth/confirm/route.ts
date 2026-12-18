import { createServerClient } from '@supabase/ssr';
import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import {
  PRIVATE_NO_STORE_HEADERS,
  resolveSafeRequestOrigin,
  sanitizeInternalRedirectPath,
} from '@/lib/security';
import { getSupabasePublicConfig } from '@/lib/supabase/config';

export const dynamic = 'force-dynamic';

function getDefaultNextPath(type: EmailOtpType | null): string {
  if (type === 'recovery') return '/account/update-password';
  if (type === 'signup' || type === 'email') return '/account/verified';
  return '/portal#workspaces';
}

function redirectNoStore(url: URL): NextResponse {
  const res = NextResponse.redirect(url);
  Object.entries(PRIVATE_NO_STORE_HEADERS).forEach(([k, v]) => res.headers.set(k, v));
  res.headers.set('Pragma', 'no-cache');
  res.headers.set('Expires', '0');
  return res;
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const publicOrigin = resolveSafeRequestOrigin(request);
  const code = requestUrl.searchParams.get('code');
  const tokenHash = requestUrl.searchParams.get('token_hash');
  const type = requestUrl.searchParams.get('type') as EmailOtpType | null;
  const fallbackNext = getDefaultNextPath(type);
  const safeNextPath = sanitizeInternalRedirectPath(requestUrl.searchParams.get('next'), fallbackNext);
  const redirectUrl = new URL(safeNextPath, publicOrigin);
  const errorKind =
    type === 'recovery' || redirectUrl.pathname === '/account/update-password'
      ? 'recovery'
      : 'confirmation';
  const config = getSupabasePublicConfig();

  if (!config) {
    return redirectNoStore(new URL('/login?authError=configuration', publicOrigin));
  }

  if (!code && (!tokenHash || !type)) {
    return redirectNoStore(new URL(`/login?authError=${errorKind}`, publicOrigin));
  }

  const response = redirectNoStore(redirectUrl);

  const supabase = createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, {
            ...(options ?? {}),
            path: options?.path ?? '/',
            sameSite: options?.sameSite ?? 'lax',
            secure: options?.secure ?? process.env.NODE_ENV === 'production',
          });
        });
      },
    },
  });

  try {
    const { error } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: type! });

    if (error) {
      return redirectNoStore(new URL(`/login?authError=${errorKind}`, publicOrigin));
    }
  } catch {
    return redirectNoStore(new URL(`/login?authError=${errorKind}`, publicOrigin));
  }

  return response;
}
