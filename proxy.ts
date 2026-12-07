import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabasePublicConfig } from './lib/supabase/config';

export async function proxy(request: NextRequest) {
  const config = getSupabasePublicConfig();
  if (!config) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  try {
    await supabase.auth.getClaims();
  } catch {
    // Allow request to proceed cleanly if upstream auth refresh briefly fails
  }
  return response;
}

export const config = {
  matcher: [
    '/portal/:path*',
    '/dashboard/:path*',
    '/api/account/:path*',
    '/api/reports/:path*',
    '/api/billing/google-play/verify',
    '/auth/:path*',
    '/account/:path*',
    '/account-deletion',
  ],
};
