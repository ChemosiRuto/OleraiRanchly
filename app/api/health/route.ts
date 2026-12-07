import { NextResponse } from 'next/server';
import { getSupabasePublicConfig } from '@/lib/supabase/config';

export const dynamic = 'force-dynamic';

/**
 * Lightweight deployment health & configuration readiness probe for Vercel.
 * Returns only non-sensitive boolean status flags — never exposes secrets.
 */
export async function GET() {
  const supabasePublic = Boolean(getSupabasePublicConfig());
  const supabaseAdmin = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
  const emailDelivery = Boolean(process.env.RESEND_API_KEY?.trim());

  return NextResponse.json(
    {
      ok: supabasePublic,
      service: 'olerai-ranchly',
      environment: process.env.VERCEL_ENV || process.env.NODE_ENV || 'development',
      billingModel: 'web-managed-consumption-only-android',
      timestamp: new Date().toISOString(),
      checks: {
        supabasePublic,
        supabaseAdmin,
        emailDelivery,
      },
    },
    {
      status: supabasePublic ? 200 : 503,
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    },
  );
}
